/*
 * project/exporter.js – eksport projektu do ZIP (gotowy do Android Studio i GitHub Actions),
 * import ZIP, zapis/odczyt projektu w adresie URL (podgląd na telefonie).
 */
(function () {
  'use strict';
  const CC = window.CC;

  function folderName(p) { return (p.name || 'MyApplication').replace(/[^A-Za-z0-9_-]+/g, ''); }

  function dataUrlToBytes(s) {
    const b64 = s.slice(s.indexOf(',') + 1);
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function bytesToB64url(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function b64urlToBytes(s) {
    s = s.replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    const bin = atob(s);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  async function pipe(bytes, stream) {
    return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
  }

  /**
   * Biblioteki używane w kodzie, których nie ma w domyślnym szablonie (korutyny, ViewModel, LiveData,
   * RecyclerView, CardView) – dopisywane do libs.versions.toml i app/build.gradle.kts,
   * aby projekt skompilował się w Android Studio tak samo, jak działa w symulatorze.
   */
  function addUsedLibraries(src, prof) {
    const code = Object.entries(src).filter(([k, v]) => /\.kt$/.test(k) && typeof v === 'string').map(([, v]) => v).join('\n');
    const xml = Object.entries(src).filter(([k, v]) => /\/res\/layout/.test(k) && typeof v === 'string').map(([, v]) => v).join('\n');
    const legacy = prof.id === 'legacy';
    const LIB = {
      lifecycle: { ver: legacy ? '2.7.0' : '2.8.7', libs: [['androidx-lifecycle-runtime-ktx', 'androidx.lifecycle', 'lifecycle-runtime-ktx'], ['androidx-lifecycle-viewmodel-ktx', 'androidx.lifecycle', 'lifecycle-viewmodel-ktx'], ['androidx-lifecycle-livedata-ktx', 'androidx.lifecycle', 'lifecycle-livedata-ktx']], when: /lifecycleScope|viewModelScope|ViewModel\b|LiveData|repeatOnLifecycle|androidx\.lifecycle/ },
      coroutines: { ver: legacy ? '1.7.3' : '1.9.0', libs: [['kotlinx-coroutines-android', 'org.jetbrains.kotlinx', 'kotlinx-coroutines-android']], when: /kotlinx\.coroutines|\blaunch\s*\{|\bdelay\(|StateFlow|\bflow\s*\{|withContext/ },
      recyclerview: { ver: '1.3.2', libs: [['androidx-recyclerview', 'androidx.recyclerview', 'recyclerview']], when: /RecyclerView/, xml: /RecyclerView/ },
      cardview: { ver: '1.0.0', libs: [['androidx-cardview', 'androidx.cardview', 'cardview']], when: /androidx\.cardview/, xml: /<androidx\.cardview/ }
    };
    const tomlPath = 'gradle/libs.versions.toml', gPath = 'app/build.gradle.kts';
    let toml = src[tomlPath], gradle = src[gPath];
    if (typeof toml !== 'string' || typeof gradle !== 'string') return src;
    for (const [key, L] of Object.entries(LIB)) {
      if (!(L.when.test(code) || (L.xml && L.xml.test(xml)))) continue;
      if (!new RegExp('^' + key + '\\s*=', 'm').test(toml)) toml = toml.replace(/\[versions\]\s*\n/, m => m + `${key} = "${L.ver}"\n`);
      for (const [alias, group, name] of L.libs) {
        if (!toml.includes(alias + ' =')) toml = toml.replace(/\[libraries\]\s*\n/, m => m + `${alias} = { group = "${group}", name = "${name}", version.ref = "${key}" }\n`);
        const acc = 'libs.' + alias.replace(/-/g, '.');
        if (!gradle.includes(acc)) gradle = gradle.replace(/dependencies\s*\{\s*\n/, m => m + `    implementation(${acc})\n`);
      }
    }
    return Object.assign({}, src, { [tomlPath]: toml, [gPath]: gradle });
  }

  CC.exporter = {
    /** Pliki projektu gotowe do zapisu (binarne zasoby z data: URL → bajty). */
    projectFiles(profileId) {
      const p = CC.project.data;
      const prof = CC.profiles[profileId || p.profile || 'modern'] || CC.profiles.modern;
      const root = folderName(p);
      let src = Object.assign({}, CC.project.files);
      // Brakujące importy (symulator je wybacza, kompilator Kotlina – nie)
      if (CC.lint && CC.lint.fixImportsInFiles) src = CC.lint.fixImportsInFiles(src);
      src = CC.templates.applyProfile(src, prof);
      src = addUsedLibraries(src, prof);
      // Foldery testów jak w Android Studio
      for (const [k, v] of Object.entries(CC.templates.testFiles(p))) if (!(k in src)) src[k] = v;
      const files = {};
      const all = Object.assign({}, src, CC.templates.exportExtras(p, prof));
      for (const [path, content] of Object.entries(all)) {
        files[`${root}/${path}`] = typeof content === 'string' && content.startsWith('data:') ? dataUrlToBytes(content) : content;
      }
      files[`${root}/.cappycoder.json`] = JSON.stringify({ name: p.name, pkg: p.pkg, minSdk: p.minSdk, version: p.version, profile: prof.id, tool: 'CappyCoder Android' }, null, 2);
      return { files, executable: [`${root}/gradlew`] };
    },

    /** Okno eksportu: wybór profilu zgodności z wersją Android Studio. */
    exportDialog() {
      const t = CC.t;
      const { h } = CC.util;
      let chosen = CC.project.data.profile || 'modern';
      const list = h('div', { class: 'profile-list' });
      ['modern', 'newest', 'legacy'].forEach(id => {
        const pr = CC.profiles[id];
        const row = h('label', { class: 'profile-row' + (id === chosen ? ' on' : '') },
          h('input', { type: 'radio', name: 'prof', value: id, checked: id === chosen }),
          h('span', null, h('b', null, t('export.prof.' + id)), h('span', { class: 'dim' }, ` Android Studio ${pr.studio} · AGP ${pr.agp} · Gradle ${pr.gradle} · Kotlin ${pr.kotlin} · API ${pr.compileSdk}`)));
        row.querySelector('input').addEventListener('change', () => { chosen = id; list.querySelectorAll('.profile-row').forEach(r => r.classList.toggle('on', r === row)); });
        list.appendChild(row);
      });
      const problems = CC.lint.run().filter(x => x.severity === 'error');
      const body = h('div', { class: 'dlg-rich' },
        h('p', null, t('export.info')),
        list,
        problems.length ? h('p', { class: 'warn' }, t('export.hasErrors', { n: problems.length })) : h('p', { class: 'ok-text' }, t('export.noErrors')),
        h('p', { class: 'hint' }, t('export.includes')));
      CC.ui.dialog({
        title: t('menu.exportZip'), body, wide: true,
        buttons: [
          problems.length ? { label: t('export.showProblems'), onClick: () => CC.tools.show('problems') } : null,
          { label: t('dialog.cancel') },
          { label: t('build.exportZip'), primary: true, onClick: () => { CC.project.data.profile = chosen; CC.project.saveNow(); CC.exporter.exportZip(chosen); } }
        ].filter(Boolean)
      });
    },

    async exportZip(profileId) {
      try {
        const { files, executable } = CC.exporter.projectFiles(profileId);
        const blob = await CC.zip.write(files, { executable });
        CC.util.download(folderName(CC.project.data) + '.zip', blob);
        CC.bus.emit('status', CC.t('status.exported'));
        CC.ui.toast(CC.t('status.exportedSize', { kb: Math.max(1, Math.round(blob.size / 1024)) }));
      } catch (e) {
        CC.ui.dialog({ title: CC.t('menu.exportZip'), body: String(e.message || e), buttons: [{ label: 'OK', primary: true }] });
      }
    },

    exportFile(path) {
      const c = CC.project.get(path);
      const blob = typeof c === 'string' && c.startsWith('data:') ? new Blob([dataUrlToBytes(c)]) : new Blob([c], { type: 'text/plain' });
      CC.util.download(CC.util.basename(path), blob);
    },

    /** Import projektu z ZIP (eksport CappyCoder albo projekt z Android Studio). */
    async importZip(file) {
      const entries = await CC.zip.read(await file.arrayBuffer());
      const names = Object.keys(entries);
      // katalog główny = katalog zawierający settings.gradle(.kts) lub app/src/main
      const anchor = names.find(n => /(^|\/)app\/src\/main\/AndroidManifest\.xml$/.test(n));
      if (!anchor) throw new Error(CC.t('import.notAndroid'));
      const prefix = anchor.replace(/app\/src\/main\/AndroidManifest\.xml$/, '');
      const files = {};
      let meta = null;
      for (const n of names) {
        if (!n.startsWith(prefix)) continue;
        const rel = n.slice(prefix.length);
        if (!rel || /(^|\/)(build|\.gradle|\.idea|\.git)\//.test(rel) || /\.(jar|keystore|jks|apk|aab)$/.test(rel) || rel === 'local.properties') continue;
        if (rel === '.cappycoder.json') { try { meta = JSON.parse(CC.zip.text(entries[n])); } catch { /* */ } continue; }
        if (/\.(png|jpe?g|webp|gif)$/i.test(rel)) {
          const ext = CC.util.ext(rel).replace('jpg', 'jpeg');
          files[rel] = `data:image/${ext};base64,` + btoa(Array.from(entries[n], b => String.fromCharCode(b)).join(''));
        } else if (/\.(kt|kts|xml|toml|properties|pro|md|txt|json|yml|yaml|gitignore|java)$/i.test(rel) || /^(\.gitignore|gradlew)$/.test(rel)) {
          files[rel] = CC.zip.text(entries[n]);
        }
      }
      // Pliki dodawane automatycznie przy eksporcie – nie przechowujemy ich w projekcie
      delete files['.github/workflows/build-apk.yml'];
      delete files['README.md'];
      delete files['.gitignore'];
      delete files['gradlew'];
      delete files['gradlew.bat'];
      const manifest = files['app/src/main/AndroidManifest.xml'] || '';
      const gradle = files['app/build.gradle.kts'] || files['app/build.gradle'] || '';
      const pkg = (meta && meta.pkg) || (/namespace\s*=?\s*["']([\w.]+)["']/.exec(gradle) || /package="([\w.]+)"/.exec(manifest) || [])[1] || 'com.example.app';
      const minSdk = (meta && meta.minSdk) || +((/minSdk\s*=?\s*(\d+)/.exec(gradle) || [])[1] || 24);
      const settings = files['settings.gradle.kts'] || files['settings.gradle'] || '';
      const name = (meta && meta.name) || (/rootProject\.name\s*=\s*["']([^"']+)["']/.exec(settings) || [])[1] || file.name.replace(/\.zip$/i, '');
      const profile = (meta && meta.profile) || 'modern';
      return { name, pkg, minSdk, version: 2, profile, files };
    },

    /** Kodowanie projektu do fragmentu URL (#run=...) – podgląd na telefonie. */
    async encodeForUrl() {
      const text = new TextEncoder().encode(JSON.stringify(CC.project.data));
      if (typeof CompressionStream === 'undefined') return 'j' + bytesToB64url(text);
      return 'z' + bytesToB64url(await pipe(text, new CompressionStream('deflate-raw')));
    },

    async decodeFromUrl(s) {
      const kind = s[0];
      const bytes = b64urlToBytes(s.slice(1));
      const raw = kind === 'z' ? await pipe(bytes, new DecompressionStream('deflate-raw')) : bytes;
      return JSON.parse(new TextDecoder().decode(raw));
    }
  };
})();
