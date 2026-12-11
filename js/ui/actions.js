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
    /**
     * Przed zamianą bieżącego projektu pyta, co z nim zrobić (zostaw na liście / pobierz ZIP / usuń).
     * Projekty są zapisywane automatycznie, więc „zachowaj” po prostu przełącza projekt.
     */
    guardCurrent(next) {
      const cur = CC.project.data;
      if (!cur || !Object.keys(cur.files || {}).length) { next(); return; }
      CC.project.saveNow();
      const body = h('div', { class: 'form' },
        h('p', null, t('save.question', { name: cur.name })),
        h('p', { class: 'hint' }, t('save.hint')));
      CC.ui.dialog({
        title: t('save.title'), body,
        buttons: [
          { label: t('dialog.cancel') },
          { label: t('save.discard'), danger: true, onClick: () => { CC.projectStore.remove(cur.id).then(next); } },
          { label: t('save.zip'), onClick: () => { CC.exporter.exportZip(CC.defaultProfile()).then(next); } },
          { label: t('save.keep'), primary: true, onClick: next }
        ]
      });
    },

    /* ---------- Projekt ---------- */
    newProject() {
      A.guardCurrent(() => A.newProjectDialog());
    },

    newProjectDialog() {
      const tpls = CC.templates.list;
      let chosen = 'empty';
      const grid = h('div', { class: 'tpl-grid' });
      tpls.forEach(id => {
        const card = h('div', { class: 'tpl-card' + (id === chosen ? ' on' : ''), tabindex: 0 },
          h('div', { class: 'tpl-preview tpl-' + id }, h('span')),
          h('b', null, t('tpl.' + id)), h('span', { class: 'dim' }, t('tpl.' + id + '.desc')));
        const pick = () => { chosen = id; grid.querySelectorAll('.tpl-card').forEach(c => c.classList.toggle('on', c === card)); };
        card.addEventListener('click', pick);
        card.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } });
        grid.appendChild(card);
      });
      const name = h('input', { class: 'field', value: 'My Application' });
      const pkg = h('input', { class: 'field', value: 'com.example.myapplication' });
      name.addEventListener('input', () => { pkg.value = 'com.example.' + (name.value.toLowerCase().replace(/[^a-z0-9]/g, '') || 'app'); });
      const minSdk = h('select', { class: 'field' });
      [[21, 'Lollipop 5.0'], [24, 'Nougat 7.0'], [26, 'Oreo 8.0'], [28, 'Pie 9.0'], [30, 'R 11'], [33, 'Tiramisu 13'], [35, 'Vanilla Ice Cream 15']].forEach(([v, l]) => minSdk.appendChild(h('option', { value: v }, `API ${v} ("${l}")`)));
      minSdk.value = 24;
      const lang = h('select', { class: 'field' });
      [['en', t('np.lang.en')], ['pl', t('np.lang.pl')], ['both', t('np.lang.both')]].forEach(([v, l]) => lang.appendChild(h('option', { value: v }, l)));
      lang.value = CC.i18n.lang === 'pl' ? 'both' : 'en';
      const prof = h('select', { class: 'field' });
      ['custom', 'studio', 'modern', 'newest', 'legacy'].filter(id => CC.profiles[id]).map(id => [id, CC.profiles[id]]).forEach(([id, P]) => prof.appendChild(h('option', { value: id }, t('export.prof.' + id) + ` — AGP ${P.agp}, Kotlin ${P.kotlin}`)));
      prof.value = CC.defaultProfile();
      const body = h('div', { class: 'form' },
        h('div', { class: 'form-label' }, t('np.template')), grid,
        h('div', { class: 'form-row2' },
          h('label', null, t('np.name'), name),
          h('label', null, t('np.package'), pkg)),
        h('div', { class: 'form-row2' },
          h('label', null, t('np.appLang'), lang),
          h('label', null, t('np.minSdk'), minSdk)),
        h('label', null, t('np.studio'), prof),
        h('p', { class: 'hint' }, t('np.codeLang')));
      CC.ui.dialog({
        title: t('np.title'), body, wide: true,
        buttons: [{ label: t('dialog.cancel') }, {
          label: t('np.finish'), primary: true, onClick: () => {
            if (!/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/.test(pkg.value)) { CC.ui.toast(t('np.badPackage')); return false; }
            const p = CC.templates.create({ name: name.value.trim() || 'My Application', pkg: pkg.value.trim(), minSdk: +minSdk.value, template: chosen, lang: lang.value });
            p.profile = prof.value;
            A.switchTo(p);
            CC.bus.emit('status', t('status.created', { name: p.name }));
          }
        }]
      });
    },

    /** Przełącza IDE na inny projekt. */
    switchTo(p) {
      CC.util.store.set('cc.tabs', null);
      CC.emulator.stop(true);
      CC.project.replace(p);
    },

    openZip() {
      A.guardCurrent(() => {
        const input = h('input', { type: 'file', accept: '.zip,application/zip' });
        input.addEventListener('change', async () => {
          const f = input.files[0];
          if (!f) return;
          try {
            const p = await CC.exporter.importZip(f);
            p.id = CC.projectStore.newId();
            A.switchTo(p);
            CC.bus.emit('status', t('status.imported', { name: p.name }));
          } catch (e) {
            CC.ui.dialog({ title: t('import.title'), body: String(e.message || e), buttons: [{ label: 'OK', primary: true }] });
          }
        });
        input.click();
      });
    },

    /** Moje projekty: otwórz, zmień nazwę, duplikuj, usuń. */
    async myProjects() {
      CC.project.saveNow();
      const list = h('div', { class: 'proj-list' });
      const fill = async () => {
        list.innerHTML = '';
        const items = await CC.projectStore.list();
        if (!items.length) list.appendChild(h('p', { class: 'dim' }, t('proj.none')));
        items.forEach(it => {
          const isCur = it.id === CC.project.data.id;
          const when = it.updatedAt ? new Date(it.updatedAt).toLocaleString(CC.i18n.lang) : '';
          const row = h('div', { class: 'proj-row' + (isCur ? ' current' : '') },
            h('span', { class: 'proj-ic', html: icon('folder', 18) }),
            h('div', { class: 'proj-meta' },
              h('b', null, it.name + (isCur ? ' · ' + t('proj.current') : '')),
              h('span', { class: 'dim' }, `${it.pkg || ''} · ${when} · ${t('proj.files', { n: it.files || 0 })}`)),
            h('div', { class: 'proj-actions' },
              isCur ? null : h('button', { class: 'btn primary small', onclick: async () => { const d = await CC.projectStore.get(it.id); if (d) { A.switchTo(d); close(); } } }, t('proj.open')),
              h('button', { class: 'icon-btn', title: t('proj.rename'), html: icon('edit', 15), onclick: () => CC.ui.prompt(t('proj.rename'), t('np.name'), it.name, async v => { if (!v) return; const d = isCur ? CC.project.data : await CC.projectStore.get(it.id); d.name = v; await CC.projectStore.put(d); if (isCur) CC.bus.emit('project:renamed'); fill(); }) }),
              h('button', { class: 'icon-btn', title: t('proj.duplicate'), html: icon('copy', 15), onclick: async () => { const d = JSON.parse(JSON.stringify(isCur ? CC.project.data : await CC.projectStore.get(it.id))); d.id = CC.projectStore.newId(); d.name += ' (2)'; await CC.projectStore.put(d); fill(); } }),
              isCur ? h('button', { class: 'icon-btn', title: t('menu.exportZip'), html: icon('download', 15), onclick: () => CC.exporter.exportDialog() }) : null,
              isCur ? null : h('button', { class: 'icon-btn danger', title: t('proj.delete'), html: icon('trash', 15), onclick: () => CC.ui.confirm(t('proj.delete'), t('proj.deleteQ', { name: it.name }), async () => { await CC.projectStore.remove(it.id); fill(); }, true) })));
          list.appendChild(row);
        });
      };
      let close = () => {};
      const dlg = CC.ui.dialog({
        title: t('proj.title'), body: list, wide: true,
        buttons: [{ label: t('menu.openZip'), onClick: () => { A.openZip(); } }, { label: t('menu.newProject'), onClick: () => { A.newProject(); } }, { label: 'OK', primary: true }]
      });
      if (dlg && dlg.close) close = dlg.close; else close = () => { const s = document.querySelector('.modal-scrim'); if (s) s.remove(); };
      fill();
    },

    /** Znajdź w plikach (Ctrl+Shift+F). */
    findInFiles(initial) {
      const q = h('input', { class: 'field', value: initial || '', placeholder: t('find.find'), spellcheck: 'false' });
      const cs = h('input', { type: 'checkbox' });
      const res = h('div', { class: 'fif-results' });
      const run = () => {
        res.innerHTML = '';
        const needle = q.value;
        if (!needle) return;
        let total = 0;
        CC.project.paths().forEach(p => {
          const text = CC.project.get(p);
          if (typeof text !== 'string' || text.startsWith('data:')) return;
          const lines = text.split('\n');
          const hits = [];
          lines.forEach((l, i) => {
            const idx = cs.checked ? l.indexOf(needle) : l.toLowerCase().indexOf(needle.toLowerCase());
            if (idx >= 0) hits.push({ line: i + 1, col: idx + 1, text: l });
          });
          if (!hits.length) return;
          total += hits.length;
          res.appendChild(h('div', { class: 'fif-file' }, h('b', null, CC.util.basename(p)), h('span', { class: 'dim' }, ' ' + p)));
          hits.slice(0, 50).forEach(hh => {
            const pre = CC.util.esc(hh.text.slice(Math.max(0, hh.col - 41), hh.col - 1));
            const mid = CC.util.esc(hh.text.substr(hh.col - 1, needle.length));
            const post = CC.util.esc(hh.text.slice(hh.col - 1 + needle.length, hh.col + 80));
            const row = h('button', { class: 'fif-hit', html: `<span class="ln">${hh.line}</span><code>${pre.trimStart()}<mark>${mid}</mark>${post}</code>` });
            row.addEventListener('click', () => { CC.tabs.goto(p, hh.line, hh.col); });
            res.appendChild(row);
          });
        });
        res.prepend(h('div', { class: 'dim fif-sum' }, t('find.inFilesCount', { n: total })));
      };
      q.addEventListener('input', CC.util.debounce(run, 200));
      cs.addEventListener('change', run);
      CC.ui.dialog({ title: t('find.inFiles'), wide: true, enterSubmits: false, body: h('div', { class: 'form' }, h('div', { class: 'form-row2' }, q, h('label', { class: 'check' }, cs, ' ', t('find.case'))), res), buttons: [{ label: 'OK', primary: true }] });
      run();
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
        h('h2', null, 'CappyCoder ', h('span', { class: 'brand-android' }, 'Android')),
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
