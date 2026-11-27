/*
 * app.js – start aplikacji: menu główne, pasek narzędzi (uruchamianie, motyw, język),
 * pasek stanu, skróty klawiszowe, tryb podglądu na telefonie (#run=...).
 */
(function () {
  'use strict';
  const CC = window.CC;
  const { h, icon } = CC.util;
  const t = (k, p) => CC.t(k, p);

  const APP = CC.app = {
    gotoUsage: id => CC.actions.gotoUsage(id),

    menus() {
      const A = CC.actions;
      const tab = () => CC.tabs.current();
      return [
        ['menu.file', [
          { label: t('menu.newProject'), fn: A.newProject },
          { label: t('menu.openZip'), fn: A.openZip },
          { label: t('menu.exportZip'), key: '', fn: () => CC.exporter.exportZip() },
          { label: t('menu.exportFile'), disabled: !CC.tabs.active, fn: () => CC.exporter.exportFile(CC.tabs.active) },
          '-',
          { label: t('new.activity'), fn: A.newActivity },
          { label: t('new.kotlin'), fn: () => A.newKotlinFile() },
          { label: t('new.layout'), fn: A.newLayout },
          { label: t('new.values'), fn: A.newValues },
          { label: t('new.drawable'), fn: A.newDrawable },
          { label: t('new.image'), fn: A.importImage },
          { label: t('new.localization'), fn: A.newLocale },
          '-',
          { label: t('menu.projectStructure'), fn: A.projectSettings },
          { label: t('menu.reset'), fn: A.resetAll }
        ]],
        ['menu.edit', [
          { label: t('menu.undo'), key: 'Ctrl+Z', fn: () => { const x = tab(); if (x && x.layout && x.layout.mode === 'design') x.layout.undo(); else document.execCommand('undo'); } },
          { label: t('menu.redo'), key: 'Ctrl+Y', fn: () => { const x = tab(); if (x && x.layout && x.layout.mode === 'design') x.layout.redo(); else document.execCommand('redo'); } },
          '-',
          { label: t('menu.format'), key: 'Ctrl+Alt+L', fn: () => { const x = tab(); if (x && x.code) x.code.format(); } },
          { label: t('menu.comment'), key: 'Ctrl+/', fn: () => { const x = tab(); if (x && x.code) x.code.toggleComment(); } },
          { label: t('menu.complete'), key: 'Ctrl+Space', fn: () => { const x = tab(); if (x && x.code) { x.code.focus(); x.code.complete(true); } } }
        ]],
        ['menu.view', [
          { label: 'Project', fn: () => document.getElementById('leftPanel').classList.toggle('hidden') },
          { label: 'Logcat', fn: () => CC.tools.toggle('logcat') },
          { label: 'Build', fn: () => CC.tools.toggle('build') },
          { label: 'Problems', fn: () => CC.tools.toggle('problems') },
          { label: 'Terminal', fn: () => CC.tools.toggle('terminal') },
          { label: 'Running Devices', fn: () => CC.tools.toggle('running') },
          { label: 'Device Manager', fn: () => CC.tools.toggle('devices') },
          '-',
          { label: t('menu.toggleTheme'), fn: () => CC.theme.toggle() }
        ]],
        ['menu.build', [
          { label: 'Make Project', key: 'Ctrl+F9', fn: () => CC.device.make() },
          { label: 'Build APK', fn: () => CC.device.buildApk() },
          { label: t('menu.clean'), fn: () => { CC.tools.logs = []; CC.tools.renderLogs(); CC.device.make(); } }
        ]],
        ['menu.run', [
          { label: t('run.runApp'), key: 'Shift+F10', fn: A.run },
          { label: t('run.apply'), key: 'Ctrl+F10', fn: A.applyChanges },
          { label: t('run.stop'), key: 'Ctrl+F2', fn: A.stop },
          '-',
          { label: t('dm.pairUsb'), fn: () => CC.device.connectUsb() },
          { label: t('dm.phoneLink'), fn: () => CC.device.sharePreview() }
        ]],
        ['menu.tools', [
          { label: 'Device Manager', fn: () => CC.tools.show('devices') },
          { label: 'Lint (Inspect Code)', fn: () => { CC.lint.run(); CC.tools.show('problems'); } },
          { label: t('menu.extended'), fn: () => { CC.tools.show('running'); CC.emulator.extended.classList.remove('hidden'); } }
        ]],
        ['menu.help', [
          { label: t('menu.shortcuts'), fn: A.shortcuts },
          { label: t('menu.kotlinDocs'), fn: () => window.open('https://kotlinlang.org/docs/home.html', '_blank', 'noopener') },
          { label: t('menu.androidDocs'), fn: () => window.open('https://developer.android.com/develop', '_blank', 'noopener') },
          '-',
          { label: t('menu.about'), fn: A.about }
        ]]
      ];
    },

    buildMenubar() {
      const bar = document.getElementById('menubar');
      bar.innerHTML = '';
      APP.menus().forEach(([key, items]) => {
        const b = h('button', { class: 'menu-btn' }, t(key));
        b.addEventListener('click', e => {
          const r = b.getBoundingClientRect();
          // pobierz świeże pozycje (np. dla stanów "disabled")
          const fresh = APP.menus().find(m => m[0] === key)[1];
          CC.ui.menu(r.left, r.bottom + 2, fresh);
          e.stopPropagation();
        });
        b.addEventListener('mouseenter', () => { if (document.querySelector('.ctx-menu') && document.activeElement !== b) b.click(); });
        bar.appendChild(b);
      });
    },

    buildToolbar() {
      const tb = document.getElementById('mainToolbar');
      tb.innerHTML = '';
      const proj = h('span', { class: 'proj-chip', title: t('menu.projectStructure') }, icon('folder', 14), ' ', CC.project.data.name);
      proj.addEventListener('click', CC.actions.projectSettings);
      const target = h('select', { class: 'cc-select', id: 'runTarget', title: t('run.target') });
      CC.DEVICES.forEach(d => target.appendChild(h('option', { value: d.id }, `📱 ${d.name} API ${d.api}`)));
      CC.device.usbDevices.forEach((d, i) => target.appendChild(h('option', { value: 'usb:' + i }, `🔌 ${CC.device.label(d)}`)));
      target.appendChild(h('option', { value: 'link' }, `🔗 ${t('dm.phoneLink')}`));
      target.value = CC.emulator.device;
      target.addEventListener('change', () => {
        const v = target.value;
        if (v === 'link') { CC.device.sharePreview(); target.value = CC.emulator.device; return; }
        if (v.startsWith('usb:')) { CC.device.deviceDialog(CC.device.usbDevices[+v.slice(4)]); target.value = CC.emulator.device; return; }
        CC.emulator.device = v; CC.util.store.set('cc.emu.device', v); CC.emulator.buildToolbar(); CC.emulator.applyDevice();
      });
      const running = CC.emulator.rt && CC.emulator.rt.running;
      tb.append(
        proj,
        h('span', { class: 'tb-flex' }),
        h('span', { class: 'app-chip' }, h('span', { class: 'fi fi-mod' }, '▣'), ' app'),
        target,
        h('button', { class: 'icon-btn run' + (running ? ' rerun' : ''), id: 'btnRun', title: (running ? t('run.rerun') : t('run.runApp')) + ' (Shift+F10)', html: icon(running ? 'sync' : 'run', 16), onclick: () => CC.actions.run() }),
        h('button', { class: 'icon-btn', id: 'btnStop', title: t('run.stop') + ' (Ctrl+F2)', html: icon('stop', 14), disabled: !running, onclick: () => CC.actions.stop() }),
        h('button', { class: 'icon-btn', title: 'Make Project (Ctrl+F9)', html: icon('hammer', 16), onclick: () => CC.device.make() }),
        h('button', { class: 'icon-btn', title: t('menu.exportZip'), html: icon('download', 16), onclick: () => CC.exporter.exportZip() }),
        h('span', { class: 'tb-sep' }),
        APP.langSwitch(),
        h('button', { class: 'icon-btn', id: 'btnTheme', title: t('theme.toggle'), onclick: () => CC.theme.toggle() })
      );
      CC.theme.apply();
    },

    langSwitch() {
      const seg = h('div', { class: 'lang-switch', role: 'group', 'aria-label': 'Language' });
      ['pl', 'en'].forEach((l, i) => {
        if (i) seg.appendChild(h('span', { class: 'lang-sep' }, '|'));
        const b = h('button', { class: 'lang-btn' + (CC.i18n.lang === l ? ' on' : ''), 'aria-pressed': String(CC.i18n.lang === l) }, l.toUpperCase());
        b.addEventListener('click', () => CC.i18n.set(l));
        seg.appendChild(b);
      });
      return seg;
    },

    statusBar() {
      CC.bus.on('cursor', ({ line, col }) => { const s = document.getElementById('statusPos'); if (s) s.textContent = col ? `${line}:${col}` : `${line}`; });
      CC.bus.on('tab:active', p => { const s = document.getElementById('statusFile'); if (s) s.textContent = p ? `${p.split('/').slice(-1)[0]} · ${CC.util.langOf(p) === 'kotlin' ? 'Kotlin' : CC.util.langOf(p).toUpperCase()} · UTF-8 · LF` : ''; });
      CC.bus.on('run:state', st => {
        const s = document.getElementById('statusRun');
        if (s) { s.textContent = t('run.state.' + st); s.className = 'st-run ' + st; }
        APP.buildToolbar();
      });
      CC.bus.on('project:saved', () => { const s = document.getElementById('statusSaved'); if (s) { s.textContent = t('status.autosaved'); } });
    },

    shortcuts() {
      document.addEventListener('keydown', e => {
        const mod = e.ctrlKey || e.metaKey;
        if (e.shiftKey && e.key === 'F10') { e.preventDefault(); CC.actions.run(); }
        else if (mod && e.key === 'F10') { e.preventDefault(); CC.actions.applyChanges(); }
        else if (mod && e.key === 'F2') { e.preventDefault(); CC.actions.stop(); }
        else if (mod && e.key === 'F9') { e.preventDefault(); CC.device.make(); }
        else if (mod && e.key === 's' && !e.target.closest('.ce')) { e.preventDefault(); CC.project.saveNow(); CC.bus.emit('status', t('status.saved')); }
        else if (e.altKey && e.key === '6') { e.preventDefault(); CC.tools.toggle('logcat'); }
      });
    },

    /** Tryb podglądu na telefonie: #run=<projekt> */
    async phoneMode(code) {
      document.body.classList.add('phone-mode');
      const host = document.getElementById('phoneHost');
      host.classList.remove('hidden');
      try {
        const data = await CC.exporter.decodeFromUrl(code);
        CC.project.data = data;
        CC.project.saveNow = () => {};
        CC.project.save = () => {};
      } catch (e) {
        host.textContent = t('dev.linkBroken');
        return;
      }
      CC.emulator.init(host.querySelector('.phone-emu'), { fullscreen: true });
      CC.emulator.device = window.innerWidth > 900 ? 'tablet' : 'medium';
      CC.emulator.applyDevice();
      CC.emulator.state.realSensors = false;
      host.querySelector('.phone-start').addEventListener('click', () => {
        host.querySelector('.phone-start').remove();
        CC.emulator.toggleRealSensors();
        CC.emulator.run();
      });
    },

    start() {
      CC.theme.apply();
      document.documentElement.lang = CC.i18n.lang;
      CC.i18n.apply(document);
      const hash = location.hash;
      if (hash.startsWith('#run=')) { APP.phoneMode(hash.slice(5)); return; }
      CC.project.init();
      CC.projectTree.init(document.getElementById('projectTree'));
      CC.tabs.init(document.getElementById('tabBar'), document.getElementById('editorHost'));
      CC.emulator.init(document.getElementById('paneRunning'));
      CC.tools.init();
      APP.buildMenubar();
      APP.buildToolbar();
      APP.statusBar();
      APP.shortcuts();
      CC.tabs.restore();
      CC.device.refresh();
      CC.bus.on('lang', () => { APP.buildMenubar(); APP.buildToolbar(); CC.tabs.renderBar(); CC.lint.run(); });
      CC.bus.on('project:loaded', () => { APP.buildToolbar(); CC.tools.buildTerminal(); });
      CC.bus.on('project:renamed', () => { APP.buildToolbar(); CC.projectTree.render(); });
      CC.bus.on('devices:changed', () => APP.buildToolbar());
      CC.bus.on('theme', () => { const tab = CC.tabs.current(); if (tab && tab.code) tab.code.render(); });
      CC.bus.emit('logcat', { level: 'I', tag: 'CappyCoder', msg: 'CappyCoder - Android ready · Kotlin ' + CC.versions.kotlin, pid: 0, time: new Date() });
      const btnProject = document.getElementById('btnProject');
      const left = document.getElementById('leftPanel');
      if (CC.util.store.get('cc.leftHidden', false)) { left.classList.add('hidden'); btnProject.classList.remove('on'); }
      btnProject.addEventListener('click', () => {
        left.classList.toggle('hidden');
        btnProject.classList.toggle('on', !left.classList.contains('hidden'));
        CC.util.store.set('cc.leftHidden', left.classList.contains('hidden'));
        const tab = CC.tabs.current(); if (tab && tab.layout) requestAnimationFrame(() => tab.layout.canvas.applyZoom());
      });
      document.getElementById('emptyNewActivity').addEventListener('click', CC.actions.newActivity);
      document.getElementById('emptyRun').addEventListener('click', CC.actions.run);
    }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', APP.start);
  else APP.start();
})();
