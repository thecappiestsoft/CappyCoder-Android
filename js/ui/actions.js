/*
 * ui/actions.js – akcje IDE: nowy projekt, import/eksport, nowe pliki i zasoby, uruchamianie, ustawienia projektu.
 */
(function () {
  'use strict';
  const CC = window.CC;
  const { h, icon } = CC.util;
  const t = (k, p) => CC.t(k, p);
  const MAIN = 'app/src/main';

  const A = CC.actions = {
    /* ---------- Projekt ---------- */
    newProject() {
      const tpls = CC.templates.list;
      let chosen = 'counter';
      const grid = h('div', { class: 'tpl-grid' });
      tpls.forEach(id => {
        const card = h('div', { class: 'tpl-card' + (id === chosen ? ' on' : '') },
          h('div', { class: 'tpl-preview tpl-' + id }, h('span')),
          h('b', null, t('tpl.' + id)), h('span', { class: 'dim' }, t('tpl.' + id + '.desc')));
        card.addEventListener('click', () => { chosen = id; grid.querySelectorAll('.tpl-card').forEach(c => c.classList.toggle('on', c === card)); });
        grid.appendChild(card);
      });
      const name = h('input', { class: 'field', value: 'My Application' });
      const pkg = h('input', { class: 'field', value: 'com.example.myapplication' });
      name.addEventListener('input', () => { pkg.value = 'com.example.' + (name.value.toLowerCase().replace(/[^a-z0-9]/g, '') || 'app'); });
      const minSdk = h('select', { class: 'field' });
      [[21, 'Lollipop 5.0'], [24, 'Nougat 7.0'], [26, 'Oreo 8.0'], [28, 'Pie 9.0'], [30, 'R 11'], [33, 'Tiramisu 13'], [35, 'Vanilla Ice Cream 15']].forEach(([v, l]) => minSdk.appendChild(h('option', { value: v }, `API ${v} ("${l}")`)));
      minSdk.value = 24;
      const body = h('div', { class: 'form' },
        h('div', { class: 'form-label' }, t('np.template')), grid,
        h('label', null, t('np.name'), name),
        h('label', null, t('np.package'), pkg),
        h('label', null, t('np.minSdk'), minSdk),
        h('label', null, t('np.language'), h('select', { class: 'field', disabled: true }, h('option', null, 'Kotlin'))),
        h('label', null, t('np.buildConfig'), h('select', { class: 'field', disabled: true }, h('option', null, 'Kotlin DSL (build.gradle.kts) + Version Catalog'))));
      CC.ui.dialog({
        title: t('np.title'), body, wide: true,
        buttons: [{ label: t('dialog.cancel') }, {
          label: t('np.finish'), primary: true, onClick: () => {
            if (!/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/.test(pkg.value)) { CC.ui.toast(t('np.badPackage')); return false; }
            const p = CC.templates.create({ name: name.value.trim() || 'My Application', pkg: pkg.value.trim(), minSdk: +minSdk.value, template: chosen });
            CC.util.store.set('cc.tabs', null);
            CC.emulator.stop(true);
            CC.project.replace(p);
            CC.bus.emit('status', t('status.created', { name: p.name }));
          }
        }]
      });
    },

    openZip() {
      const input = h('input', { type: 'file', accept: '.zip,application/zip' });
      input.addEventListener('change', async () => {
        const f = input.files[0];
        if (!f) return;
        try {
          const p = await CC.exporter.importZip(f);
          CC.util.store.set('cc.tabs', null);
          CC.emulator.stop(true);
          CC.project.replace(p);
          CC.bus.emit('status', t('status.imported', { name: p.name }));
        } catch (e) {
          CC.ui.dialog({ title: t('import.title'), body: String(e.message || e), buttons: [{ label: 'OK', primary: true }] });
        }
      });
      input.click();
    },

    projectSettings() {
      const p = CC.project.data;
      const name = h('input', { class: 'field', value: p.name });
      const minSdk = h('input', { class: 'field', type: 'number', min: 21, max: 35, value: p.minSdk });
      const body = h('div', { class: 'form' },
        h('label', null, t('np.name'), name),
        h('label', null, t('np.package'), h('input', { class: 'field', value: p.pkg, disabled: true })),
        h('label', null, t('np.minSdk'), minSdk),
        h('p', { class: 'hint' }, `compileSdk ${CC.versions.compileSdk} · targetSdk ${CC.versions.targetSdk} · AGP ${CC.versions.agp} · Kotlin ${CC.versions.kotlin} · Gradle ${CC.versions.gradle}`));
      CC.ui.dialog({
        title: t('menu.projectStructure'), body,
        buttons: [{ label: t('dialog.cancel') }, {
          label: 'OK', primary: true, onClick: () => {
            p.name = name.value.trim() || p.name;
            p.minSdk = +minSdk.value || p.minSdk;
            const g = CC.project.get('app/build.gradle.kts');
            if (g) CC.project.set('app/build.gradle.kts', g.replace(/minSdk\s*=\s*\d+/, 'minSdk = ' + p.minSdk), 'settings');
            const s = CC.project.get('settings.gradle.kts');
            if (s) CC.project.set('settings.gradle.kts', s.replace(/rootProject\.name\s*=\s*"[^"]*"/, `rootProject.name = "${p.name}"`), 'settings');
            CC.project.saveNow();
            CC.bus.emit('project:renamed');
          }
        }]
      });
    },

    /* ---------- Nowe pliki ---------- */
    newActivity() {
      CC.ui.prompt(t('new.activity'), t('new.activityName'), 'SecondActivity', name => {
        name = name.replace(/[^A-Za-z0-9_]/g, '');
        if (!/^[A-Z]/.test(name)) { CC.ui.toast(t('new.badClass')); return; }
        if (!/Activity$/.test(name)) name += 'Activity';
        if (CC.project.findClassFile(name)) { CC.ui.toast(t('new.exists', { name })); return; }
        const files = CC.project.addActivity(name);
        files.forEach(f => CC.tabs.open(f, true));
        CC.tabs.activate(files.find(f => f.endsWith('.xml')));
        CC.lint.run();
      });
    },

    newKotlinFile(dir) {
      dir = dir || CC.project.packageDir();
      const pkg = dir.replace(/^app\/src\/main\/java\//, '').replace(/\//g, '.');
      const kindSel = h('select', { class: 'field' }, ...['class', 'data class', 'object', 'interface', 'file'].map(k => h('option', { value: k }, k)));
      const name = h('input', { class: 'field', value: 'MyClass' });
      const body = h('div', { class: 'form' }, h('label', null, t('new.name'), name), h('label', null, t('new.kind'), kindSel));
      CC.ui.dialog({
        title: t('new.kotlin'), body, buttons: [{ label: t('dialog.cancel') }, {
          label: 'OK', primary: true, onClick: () => {
            const n = name.value.trim().replace(/\.kt$/, '');
            if (!/^[A-Za-z_]\w*$/.test(n)) { CC.ui.toast(t('new.badClass')); return false; }
            const path = `${dir}/${n}.kt`;
            if (CC.project.exists(path)) { CC.ui.toast(t('new.exists', { name: n })); return false; }
            const k = kindSel.value;
            const body = k === 'file' ? '' : k === 'data class' ? `data class ${n}(\n    val id: Int,\n    val name: String\n)\n` : k === 'object' ? `object ${n} {\n}\n` : k === 'interface' ? `interface ${n} {\n}\n` : `class ${n} {\n}\n`;
            CC.project.set(path, `package ${pkg}\n\n${body}`, 'new');
            CC.tabs.open(path);
          }
        }]
      });
    },

    newLayout() {
      const root = h('select', { class: 'field' }, ...['androidx.constraintlayout.widget.ConstraintLayout', 'LinearLayout', 'FrameLayout', 'RelativeLayout', 'ScrollView', 'androidx.coordinatorlayout.widget.CoordinatorLayout'].map(r => h('option', { value: r }, r)));
      const name = h('input', { class: 'field', value: 'item_row' });
      CC.ui.dialog({
        title: t('new.layout'), body: h('div', { class: 'form' }, h('label', null, t('new.fileName'), name), h('label', null, t('new.rootTag'), root)),
        buttons: [{ label: t('dialog.cancel') }, {
          label: 'OK', primary: true, onClick: () => {
            const n = name.value.trim().toLowerCase().replace(/\.xml$/, '').replace(/[^a-z0-9_]/g, '_');
            const path = CC.project.layoutPath(n);
            if (!n || CC.project.exists(path)) { CC.ui.toast(t('new.exists', { name: n })); return false; }
            const r = root.value;
            const extra = r === 'LinearLayout' ? '\n    android:orientation="vertical"' : '';
            const height = /item|row/.test(n) ? 'wrap_content' : 'match_parent';
            CC.project.set(path, `<?xml version="1.0" encoding="utf-8"?>\n<${r} xmlns:android="http://schemas.android.com/apk/res/android"\n    android:layout_width="match_parent"\n    android:layout_height="${height}"${extra}>\n\n</${r}>\n`, 'new');
            CC.tabs.open(path);
          }
        }]
      });
    },

    newValues() {
      CC.ui.prompt(t('new.values'), t('new.fileName'), 'dimens', n => {
        n = n.toLowerCase().replace(/\.xml$/, '').replace(/[^a-z0-9_]/g, '_');
        const path = `${MAIN}/res/values/${n}.xml`;
        if (!n || CC.project.exists(path)) { CC.ui.toast(t('new.exists', { name: n })); return; }
        CC.project.set(path, `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    \n</resources>\n`, 'new');
        CC.tabs.open(path);
      });
    },

    newDrawable() {
      const kind = h('select', { class: 'field' }, h('option', { value: 'shape' }, t('new.shape')), h('option', { value: 'vector' }, t('new.vector')));
      const name = h('input', { class: 'field', value: 'bg_rounded' });
      CC.ui.dialog({
        title: t('new.drawable'), body: h('div', { class: 'form' }, h('label', null, t('new.fileName'), name), h('label', null, t('new.kind'), kind)),
        buttons: [{ label: t('dialog.cancel') }, {
          label: 'OK', primary: true, onClick: () => {
            const n = name.value.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_');
            const path = `${MAIN}/res/drawable/${n}.xml`;
            if (!n || CC.project.exists(path)) { CC.ui.toast(t('new.exists', { name: n })); return false; }
            const content = kind.value === 'shape'
              ? `<?xml version="1.0" encoding="utf-8"?>\n<shape xmlns:android="http://schemas.android.com/apk/res/android"\n    android:shape="rectangle">\n    <solid android:color="#FFEADDFF" />\n    <corners android:radius="16dp" />\n    <stroke\n        android:width="1dp"\n        android:color="#FF6750A4" />\n</shape>\n`
              : `<?xml version="1.0" encoding="utf-8"?>\n<vector xmlns:android="http://schemas.android.com/apk/res/android"\n    android:width="24dp"\n    android:height="24dp"\n    android:viewportWidth="24"\n    android:viewportHeight="24">\n    <path\n        android:fillColor="#FF6750A4"\n        android:pathData="M12,17.27L18.18,21l-1.64,-7.03L22,9.24l-7.19,-0.61L12,2 9.19,8.63 2,9.24l5.46,4.73L5.82,21z" />\n</vector>\n`;
            CC.project.set(path, content, 'new');
            CC.tabs.open(path);
          }
        }]
      });
    },

    newMenuRes() {
      CC.ui.prompt(t('new.menu'), t('new.fileName'), 'bottom_nav', n => {
        n = n.toLowerCase().replace(/[^a-z0-9_]/g, '_');
        const path = `${MAIN}/res/menu/${n}.xml`;
        if (!n || CC.project.exists(path)) return;
        CC.project.set(path, `<?xml version="1.0" encoding="utf-8"?>\n<menu xmlns:android="http://schemas.android.com/apk/res/android">\n    <item\n        android:id="@+id/nav_home"\n        android:icon="@android:drawable/ic_menu_view"\n        android:title="Home" />\n    <item\n        android:id="@+id/nav_search"\n        android:icon="@android:drawable/ic_menu_search"\n        android:title="Search" />\n    <item\n        android:id="@+id/nav_settings"\n        android:icon="@android:drawable/ic_menu_preferences"\n        android:title="Settings" />\n</menu>\n`, 'new');
        CC.tabs.open(path);
      });
    },

    importImage() {
      const input = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/gif' });
      input.addEventListener('change', () => {
        const f = input.files[0];
        if (!f) return;
        if (f.size > 1.5 * 1024 * 1024) { CC.ui.toast(t('new.imageTooBig')); return; }
        const r = new FileReader();
        r.onload = () => {
          const base = f.name.toLowerCase().replace(/\.[^.]+$/, '').replace(/[^a-z0-9_]/g, '_').replace(/^(\d)/, 'img_$1');
          const ext = CC.util.ext(f.name).replace('jpeg', 'jpg');
          const path = `${MAIN}/res/drawable/${base}.${ext}`;
          CC.project.set(path, r.result, 'import');
          CC.bus.emit('status', t('status.imageAdded', { ref: '@drawable/' + base }));
          CC.tabs.open(path);
        };
        r.readAsDataURL(f);
      });
      input.click();
    },

    newLocale() {
      CC.ui.prompt(t('new.localization'), t('new.localeCode'), 'pl', code => {
        code = code.trim().replace(/[^a-zA-Z-]/g, '');
        if (!/^[a-z]{2}(-r[A-Z]{2})?$/.test(code)) { CC.ui.toast(t('new.badLocale')); return; }
        const path = `${MAIN}/res/values-${code}/strings.xml`;
        if (CC.project.exists(path)) { CC.tabs.open(path); return; }
        CC.project.set(path, CC.project.get(CC.project.stringsPath()) || '<resources>\n</resources>\n', 'new');
        CC.tabs.open(path);
      });
    },

    renameFile(path) {
      CC.ui.prompt(t('ctx.rename'), t('new.fileName'), CC.util.basename(path), n => {
        if (!n || n === CC.util.basename(path)) return;
        const to = CC.util.dirname(path) + '/' + n;
        if (!CC.project.rename(path, to)) CC.ui.toast(t('new.exists', { name: n }));
        else { CC.tabs.close(path); CC.tabs.open(to); }
      });
    },

    deleteFile(path) {
      CC.ui.confirm(t('ctx.delete'), t('confirm.delete', { name: CC.util.basename(path) }), () => { CC.tabs.close(path); CC.project.remove(path); CC.lint.run(); }, true);
    },

    /* ---------- Uruchamianie ---------- */
    run() {
      CC.tools.show('running');
      CC.lint.run();
      CC.bus.emit('logcat', { level: 'I', tag: 'CappyCoder', msg: `Launching 'app' on ${CC.emulator.deviceName()}`, pid: 0, time: new Date() });
      setTimeout(() => CC.emulator.run(), 50);
    },

    stop() { CC.emulator.stop(); },

    applyChanges() { if (CC.emulator.rt && CC.emulator.rt.running) CC.emulator.restart(); else A.run(); },

    gotoUsage(id) {
      if (!id) return;
      const camel = id.replace(/_([a-z0-9])/g, (m, c) => c.toUpperCase());
      for (const p of CC.project.kotlinFiles()) {
        const src = CC.project.get(p);
        const m = new RegExp(`R\\.id\\.${id}\\b|binding\\.${camel}\\b`).exec(src);
        if (m) { const line = src.slice(0, m.index).split('\n').length; CC.tabs.goto(p, line, m.index - src.lastIndexOf('\n', m.index - 1)); return; }
      }
      CC.ui.toast(t('le.noUsage', { id }));
    },

    shortcuts() {
      const rows = [
        ['Shift+F10', t('sc.run')], ['Ctrl+F2', t('sc.stop')], ['Ctrl+F9', t('sc.make')], ['Ctrl+Space', t('sc.complete')],
        ['Alt+Enter', t('sc.import')], ['Ctrl+/', t('sc.comment')], ['Ctrl+D', t('sc.duplicate')], ['Ctrl+Alt+L', t('sc.format')],
        ['Ctrl+S', t('sc.save')], ['Ctrl+Z / Ctrl+Y', t('sc.undo')], ['Del', t('sc.delete')], ['←↑→↓ (Shift)', t('sc.nudge')], ['Alt+↑/↓', t('sc.reorder')]
      ];
      const table = h('table', { class: 'sc-table' }, ...rows.map(([k, v]) => h('tr', null, h('td', null, h('kbd', null, k)), h('td', null, v))));
      CC.ui.dialog({ title: t('menu.shortcuts'), body: table, buttons: [{ label: 'OK', primary: true }] });
    },

    about() {
      const body = h('div', { class: 'about' },
        h('img', { src: 'assets/icons/logo.svg', width: 96, height: 96, alt: '' }),
        h('h2', null, 'CappyCoder - Android'),
        h('p', null, t('about.text')),
        h('p', { class: 'dim' }, `Kotlin ${CC.versions.kotlin} · AGP ${CC.versions.agp} · Gradle ${CC.versions.gradle} · API ${CC.versions.compileSdk}`),
        h('p', null, '© 2026 CappySoft.pl'));
      CC.ui.dialog({ title: t('menu.about'), body, buttons: [{ label: 'OK', primary: true }] });
    },

    resetAll() {
      CC.ui.confirm(t('menu.reset'), t('confirm.reset'), () => {
        try { Object.keys(localStorage).filter(k => k.startsWith('cc.')).forEach(k => localStorage.removeItem(k)); } catch { /* */ }
        location.reload();
      }, true);
    }
  };
})();
