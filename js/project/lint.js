/*
 * project/lint.js – analiza projektu (jak "Problems" / Lint w Android Studio):
 * błędy XML, brakujące zasoby, nieznane identyfikatory R.id, błędy składni Kotlina, brak ograniczeń w ConstraintLayout.
 */
(function () {
  'use strict';
  const CC = window.CC;
  const t = (k, p) => CC.t(k, p);

  function lineOf(text, index) { return text.slice(0, index).split('\n').length; }

  function findAttrLine(text, needle, from) {
    const i = text.indexOf(needle, from || 0);
    return i < 0 ? 1 : lineOf(text, i);
  }

  function xmlError(text) {
    const doc = new DOMParser().parseFromString(text, 'application/xml');
    const err = doc.querySelector('parsererror');
    if (!err) return null;
    const msg = err.textContent || '';
    const m = /line\s*(?:number\s*)?(\d+)/i.exec(msg);
    return { line: m ? +m[1] : 1, message: msg.split('\n').map(s => s.trim()).filter(Boolean).slice(0, 2).join(' ').replace(/^This page contains the following errors:/, '').replace(/Below is a rendering.*$/, '').trim() };
  }

  CC.lint = {
    run() {
      const P = CC.project;
      const problems = [];
      const add = (path, line, severity, message, extra) => problems.push(Object.assign({ path, line, severity, message }, extra || {}));
      const values = P.values();
      const allIds = new Set();
      const layouts = new Set(P.layouts());

      // ---- XML ----
      for (const path of P.paths()) {
        if (!path.endsWith('.xml')) continue;
        const text = P.get(path);
        if (typeof text !== 'string' || text.startsWith('data:')) continue;
        const e = xmlError(text);
        if (e) { add(path, e.line, 'error', e.message || t('lint.xml')); continue; }
        if (/\/res\/layout\//.test(path)) {
          const parsed = CC.layoutXml.parse(text);
          if (!parsed.root) continue;
          const seen = new Set();
          let cursor = 0;
          CC.layoutXml.walk(parsed.root, (n, parent) => {
            const id = CC.layoutXml.idOf(n);
            const tagPos = text.indexOf('<' + n.tag, cursor);
            if (tagPos >= 0) cursor = tagPos + 1;
            const line = tagPos >= 0 ? lineOf(text, tagPos) : 1;
            if (id) {
              if (seen.has(id)) add(path, line, 'error', t('lint.dupId', { id }));
              seen.add(id); allIds.add(id);
            }
            if (!n.attrs['android:layout_width'] && n.tag !== 'include' && n.tag !== 'merge') add(path, line, 'error', t('lint.noWidth', { tag: CC.layoutXml.shortTag(n.tag) }));
            if (!n.attrs['android:layout_height'] && n.tag !== 'include' && n.tag !== 'merge') add(path, line, 'error', t('lint.noHeight', { tag: CC.layoutXml.shortTag(n.tag) }));
            for (const [k, v] of Object.entries(n.attrs)) {
              const m = /^@(string|color|dimen|array|drawable|mipmap|layout)\/(\w+)$/.exec(v);
              if (m) {
                const [, type, name] = m;
                let ok = true;
                if (type === 'string') ok = name in values.string;
                else if (type === 'color') ok = name in values.color;
                else if (type === 'dimen') ok = name in values.dimen;
                else if (type === 'array') ok = name in values.array;
                else if (type === 'layout') ok = layouts.has(name);
                else ok = P.paths().some(p => new RegExp(`/res/${type}[\\w-]*/${name}\\.`).test(p));
                if (!ok) add(path, findAttrLine(text, v, tagPos), 'error', t('lint.missingRes', { ref: v }));
              }
              if (k === 'android:text' && v && !v.startsWith('@') && /[A-Za-z]/.test(v)) add(path, findAttrLine(text, `android:text="${v}"`, tagPos), 'warning', t('lint.hardcoded', { text: v }));
            }
            if (/ImageView|ImageButton/.test(n.tag) && !n.attrs['android:contentDescription']) add(path, line, 'warning', t('lint.contentDesc'));
            if (parent && /ConstraintLayout$/.test(parent.tag) && !/Guideline|Barrier|Group/.test(n.tag)) {
              const a = n.attrs;
              const hasH = Object.keys(a).some(k => /layout_constraint(Start|End|Left|Right)_to/.test(k));
              const hasV = Object.keys(a).some(k => /layout_constraint(Top|Bottom|Baseline)_to/.test(k));
              if (!hasH || !hasV) add(path, line, 'error', t('lint.notConstrained', { id: id || CC.layoutXml.shortTag(n.tag) }));
              for (const [k, v] of Object.entries(a)) {
                if (/layout_constraint\w+_to\w+Of$/.test(k) && v !== 'parent') {
                  const ref = v.replace(/^@\+?id\//, '');
                  if (!CC.layoutXml.findById(parsed.root, ref)) add(path, findAttrLine(text, k, tagPos), 'error', t('lint.badConstraint', { id: ref }));
                }
              }
            }
          });
        }
      }

      // ---- Kotlin ----
      const classNames = new Set();
      for (const path of P.kotlinFiles()) {
        const src = P.get(path);
        try { CC.kotlin.parseFile(src); } catch (e) { add(path, e.line || 1, 'error', e.message); }
        let m;
        const cre = /class\s+(\w+)/g;
        while ((m = cre.exec(src))) classNames.add(m[1]);
      }
      for (const path of P.kotlinFiles()) {
        const src = P.get(path);
        const re = /\bR\.(id|layout|string|color|array|drawable|mipmap|dimen)\.(\w+)/g;
        let m;
        while ((m = re.exec(src))) {
          const [, type, name] = m;
          if (/^\s*import/.test(src.slice(src.lastIndexOf('\n', m.index) + 1, m.index + 1))) continue;
          if (src.slice(Math.max(0, m.index - 8), m.index).endsWith('android.')) continue;
          let ok = true;
          if (type === 'id') ok = allIds.has(name);
          else if (type === 'layout') ok = layouts.has(name);
          else if (type === 'string') ok = name in values.string;
          else if (type === 'color') ok = name in values.color;
          else if (type === 'array') ok = name in values.array;
          else if (type === 'dimen') ok = name in values.dimen;
          else ok = P.paths().some(p => new RegExp(`/res/${type}[\\w-]*/${name}\\.`).test(p));
          if (!ok) add(path, lineOf(src, m.index), 'error', t('lint.unresolved', { name: `R.${type}.${name}` }));
        }
        const ire = /Intent\(\s*this(?:@\w+)?\s*,\s*(\w+)::class\.java/g;
        while ((m = ire.exec(src))) {
          if (!P.activities().some(a => a.name === m[1])) add(path, lineOf(src, m.index), 'warning', t('lint.notInManifest', { name: m[1] }));
        }
        const bre = /(\w+)Binding\.inflate/g;
        while ((m = bre.exec(src))) {
          const l = m[1].replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase();
          if (!layouts.has(l)) add(path, lineOf(src, m.index), 'error', t('lint.unresolved', { name: m[1] + 'Binding' }));
        }
      }

      // ---- Manifest ----
      const mp = P.manifestPath();
      const mtext = P.get(mp) || '';
      P.activities().forEach(a => {
        if (!classNames.has(a.name)) add(mp, findAttrLine(mtext, `.${a.name}"`), 'error', t('lint.noClass', { name: a.name }));
      });
      if (!P.activities().some(a => a.launcher)) add(mp, 1, 'warning', t('lint.noLauncher'));

      // dodatkowe reguły (importy, typy, wartości atrybutów, duplikaty zasobów…)
      let stats = { files: P.paths().length, rules: 12 };
      try { const st = CC.lintRules.run(add); stats = { files: st.files, rules: 12 + st.rules }; } catch (e) { console.warn('lintRules', e); }
      // usuń duplikaty komunikatów
      const uniq = new Map();
      problems.forEach(p => { const k = p.path + ':' + p.line + ':' + p.message; if (!uniq.has(k)) uniq.set(k, p); });
      problems.length = 0;
      problems.push(...uniq.values());
      CC.lint.stats = stats;
      CC.lint.last = problems;
      CC.bus.emit('problems', problems);
      return problems;
    },

    forFile(path) { return (CC.lint.last || []).filter(p => p.path === path); },

    fixImportsInFiles(files) { return CC.lintFixImports(files); },

    /** „Napraw wszystkie importy” w projekcie. */
    fixAllImports(only) {
      const before = CC.project.files;
      const after = CC.lintFixImports(before);
      let n = 0;
      for (const [p, v] of Object.entries(after)) if (before[p] !== v && (!only || only === p)) { CC.project.set(p, v, 'fix'); n++; }
      CC.lint.run();
      CC.bus.emit('status', CC.t('status.importsFixed', { n }));
      return n;
    }
  };
})();
