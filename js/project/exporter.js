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

  CC.exporter = {
    /** Pliki projektu gotowe do zapisu (binarne zasoby z data: URL → bajty). */
    projectFiles() {
      const p = CC.project.data;
      const root = folderName(p);
      const files = {};
      const all = Object.assign({}, CC.project.files, CC.templates.exportExtras(p));
      for (const [path, content] of Object.entries(all)) {
        files[`${root}/${path}`] = typeof content === 'string' && content.startsWith('data:') ? dataUrlToBytes(content) : content;
      }
      // Plik z metadanymi CappyCoder (pozwala zaimportować projekt z powrotem)
      files[`${root}/.cappycoder.json`] = JSON.stringify({ name: p.name, pkg: p.pkg, minSdk: p.minSdk, version: p.version, tool: 'CappyCoder - Android' }, null, 2);
      return files;
    },

    async exportZip() {
      const blob = await CC.zip.write(CC.exporter.projectFiles());
      CC.util.download(folderName(CC.project.data) + '.zip', blob);
      CC.bus.emit('status', CC.t('status.exported'));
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
        } else if (/\.(kt|kts|xml|toml|properties|pro|md|txt|json|yml|yaml|gitignore|java)$/i.test(rel) || /^\.gitignore$/.test(rel)) {
          files[rel] = CC.zip.text(entries[n]);
        }
      }
      // Pliki dodawane automatycznie przy eksporcie – nie przechowujemy ich w projekcie
      delete files['.github/workflows/build-apk.yml'];
      delete files['README.md'];
      delete files['.gitignore'];
      const manifest = files['app/src/main/AndroidManifest.xml'] || '';
      const gradle = files['app/build.gradle.kts'] || files['app/build.gradle'] || '';
      const pkg = (meta && meta.pkg) || (/namespace\s*=?\s*["']([\w.]+)["']/.exec(gradle) || /package="([\w.]+)"/.exec(manifest) || [])[1] || 'com.example.app';
      const minSdk = (meta && meta.minSdk) || +((/minSdk\s*=?\s*(\d+)/.exec(gradle) || [])[1] || 24);
      const settings = files['settings.gradle.kts'] || files['settings.gradle'] || '';
      const name = (meta && meta.name) || (/rootProject\.name\s*=\s*["']([^"']+)["']/.exec(settings) || [])[1] || file.name.replace(/\.zip$/i, '');
      return { name, pkg, minSdk, version: 1, files };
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
