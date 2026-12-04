/*
 * project/project.js – model projektu: pliki, zasoby (strings/colors/arrays),
 * aktywności z AndroidManifest.xml, autozapis w localStorage.
 * Jedynym źródłem prawdy są treści plików; edytor wizualny parsuje XML i zapisuje go z powrotem.
 */
(function () {
  'use strict';
  const CC = window.CC;
  const KEY = 'cc.project.v1';
  const MAIN = 'app/src/main';

  const resCache = new Map(); // ścieżka → {text, parsed}

  function parseValues(text) {
    const out = { string: {}, color: {}, dimen: {}, array: {}, bool: {}, integer: {} };
    if (!text) return out;
    const doc = new DOMParser().parseFromString(text, 'application/xml');
    if (doc.querySelector('parsererror')) return out;
    doc.querySelectorAll('resources > *').forEach(el => {
      const name = el.getAttribute('name');
      if (!name) return;
      const tag = el.tagName;
      if (tag === 'string') out.string[name] = unescapeAndroid(el.textContent);
      else if (tag === 'color') out.color[name] = el.textContent.trim();
      else if (tag === 'dimen') out.dimen[name] = el.textContent.trim();
      else if (tag === 'bool') out.bool[name] = el.textContent.trim();
      else if (tag === 'integer') out.integer[name] = el.textContent.trim();
      else if (tag === 'string-array' || tag === 'array' || tag === 'integer-array') {
        out.array[name] = [...el.querySelectorAll('item')].map(i => unescapeAndroid(i.textContent));
      }
    });
    return out;
  }

  function unescapeAndroid(s) {
    return s.replace(/\\n/g, '\n').replace(/\\'/g, "'").replace(/\\"/g, '"').replace(/\\@/g, '@');
  }

  const P = CC.project = {
    data: null,
    MAIN,

    get files() { return P.data ? P.data.files : {}; },

    /** Wczytuje bieżący projekt z IndexedDB (z migracją ze starego zapisu w localStorage). */
    async init() {
      const S = CC.projectStore;
      let data = null;
      const id = S.currentId();
      if (id) { try { data = await S.get(id); } catch { data = null; } }
      if (!data) {
        const legacy = CC.util.store.get(KEY, null);
        if (legacy && legacy.files) { data = legacy; data.id = data.id || S.newId(); }
      }
      if (!data) { data = CC.templates.create({ template: 'counter' }); data.id = S.newId(); }
      if (!data.id) data.id = S.newId();
      P.data = data;
      S.setCurrentId(data.id);
      await S.put(data);
      try { localStorage.removeItem(KEY); } catch { /* */ }
      CC.bus.emit('project:loaded', P.data);
    },

    /** Zastępuje bieżący projekt (nowy, zaimportowany lub otwarty z listy). */
    replace(data) {
      if (!data.id) data.id = CC.projectStore.newId();
      P.data = data;
      resCache.clear();
      CC.projectStore.setCurrentId(data.id);
      P.saveNow();
      CC.bus.emit('project:loaded', P.data);
    },

    saveNow() {
      if (!P.data || P.readonly) return;
      CC.projectStore.put(P.data).then(() => CC.bus.emit('project:saved')).catch(e => CC.bus.emit('status', 'Save error: ' + e.message));
    },
    save: CC.util.debounce(() => P.saveNow(), 600),

    get(path) { return P.files[path]; },
    exists(path) { return Object.prototype.hasOwnProperty.call(P.files, path); },

    /** source: kto zmienił plik (np. 'editor', 'designer') – aby uniknąć pętli odświeżania. */
    set(path, content, source) {
      if (P.files[path] === content) return;
      const isNew = !P.exists(path);
      P.files[path] = content;
      resCache.delete(path);
      P.save();
      CC.bus.emit('file:changed', { path, source });
      if (isNew) CC.bus.emit('files:structure');
    },

    remove(path) {
      delete P.files[path];
      resCache.delete(path);
      P.save();
      CC.bus.emit('files:structure');
    },

    rename(from, to) {
      if (!P.exists(from) || P.exists(to)) return false;
      P.files[to] = P.files[from];
      delete P.files[from];
      P.save();
      CC.bus.emit('files:structure');
      return true;
    },

    paths() { return Object.keys(P.files).sort(); },

    /* ---------- Zasoby ---------- */

    values(locale, night) {
      // Łączy wszystkie pliki res/values*/ (domyślne + kwalifikator).
      const merged = { string: {}, color: {}, dimen: {}, array: {}, bool: {}, integer: {} };
      const dirs = ['values'];
      if (night) dirs.push('values-night');
      if (locale) dirs.push('values-' + locale);
      for (const d of dirs) {
        for (const path of P.paths()) {
          if (!path.startsWith(`${MAIN}/res/${d}/`) || !path.endsWith('.xml')) continue;
          let c = resCache.get(path);
          if (!c || c.text !== P.files[path]) {
            c = { text: P.files[path], parsed: parseValues(P.files[path]) };
            resCache.set(path, c);
          }
          for (const k in merged) Object.assign(merged[k], c.parsed[k]);
        }
      }
      return merged;
    },

    locales() {
      const set = new Set();
      P.paths().forEach(p => {
        const m = new RegExp(`^${MAIN}/res/values-([a-z]{2}(?:-r[A-Z]{2})?)/`).exec(p);
        if (m) set.add(m[1]);
      });
      return [...set];
    },

    layouts() {
      return P.paths().filter(p => p.startsWith(`${MAIN}/res/layout/`) && p.endsWith('.xml'))
        .map(p => CC.util.basename(p).replace(/\.xml$/, ''));
    },

    layoutPath(name) { return `${MAIN}/res/layout/${name}.xml`; },

    stringsPath() { return `${MAIN}/res/values/strings.xml`; },

    /** Dodaje/aktualizuje <string name="..."> w strings.xml. */
    putString(name, value) {
      const path = P.stringsPath();
      let text = P.get(path) || '<resources>\n</resources>\n';
      const esc = String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/'/g, "\\'");
      const re = new RegExp(`(<string name="${name}"[^>]*>)([\\s\\S]*?)(</string>)`);
      if (re.test(text)) text = text.replace(re, `$1${esc}$3`);
      else text = text.replace('</resources>', `    <string name="${name}">${esc}</string>\n</resources>`);
      P.set(path, text, 'resources');
    },

    /* ---------- Kod i aktywności ---------- */

    kotlinFiles() { return P.paths().filter(p => p.endsWith('.kt')); },

    manifestPath() { return `${MAIN}/AndroidManifest.xml`; },

    activities() {
      const text = P.get(P.manifestPath()) || '';
      const doc = new DOMParser().parseFromString(text, 'application/xml');
      const list = [];
      doc.querySelectorAll('activity').forEach(a => {
        const name = (a.getAttribute('android:name') || '').replace(/^.*\./, '');
        const launcher = !!a.querySelector('category[android\\:name="android.intent.category.LAUNCHER"]') ||
          /LAUNCHER/.test(a.outerHTML || new XMLSerializer().serializeToString(a));
        if (name) list.push({ name, launcher });
      });
      return list;
    },

    launcherActivity() {
      const acts = P.activities();
      return (acts.find(a => a.launcher) || acts[0] || { name: 'MainActivity' }).name;
    },

    findClassFile(className) {
      const re = new RegExp(`class\\s+${className}\\b`);
      return P.kotlinFiles().find(p => re.test(P.files[p]));
    },

    /** Layout używany przez aktywność (setContentView lub ViewBinding). */
    layoutOfActivity(className) {
      const path = P.findClassFile(className);
      const src = path ? P.files[path] : '';
      let m = /setContentView\(\s*R\.layout\.(\w+)/.exec(src);
      if (m) return m[1];
      m = /(\w+)Binding\.inflate/.exec(src);
      if (m) return m[1].replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase();
      return null;
    },

    /** Aktywność powiązana z layoutem (do podglądu tools:context). */
    activityOfLayout(layout) {
      for (const a of P.activities()) if (P.layoutOfActivity(a.name) === layout) return a.name;
      return null;
    },

    addActivity(name) {
      const layout = 'activity_' + name.replace(/Activity$/, '').replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase();
      const files = CC.templates.newActivity(P.data, name, layout);
      for (const [k, v] of Object.entries(files)) P.files[k] = v;
      const mp = P.manifestPath();
      P.files[mp] = (P.files[mp] || '').replace('    </application>',
        `        <activity\n            android:name=".${name}"\n            android:exported="false" />\n    </application>`);
      P.saveNow();
      CC.bus.emit('files:structure');
      return Object.keys(files);
    },

    packageDir() { return `${MAIN}/java/${CC.templates.pkgPath(P.data.pkg)}`; }
  };
})();
