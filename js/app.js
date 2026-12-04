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
          { label: t('menu.myProjects'), key: 'Ctrl+Shift+O', fn: A.myProjects },
          { label: t('menu.openZip'), fn: A.openZip },
          { label: t('menu.exportZip'), key: '', fn: () => CC.exporter.exportDialog() },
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
          { label: t('menu.complete'), key: 'Ctrl+Space', fn: () => { const x = tab(); if (x && x.code) { x.code.focus(); x.code.complete(true); } } },
          '-',
          { label: t('menu.find'), key: 'Ctrl+F', disabled: !(tab() && tab().code), fn: () => { const x = tab(); if (x && x.code) x.code.openFind(false); } },
          { label: t('menu.replace'), key: 'Ctrl+R', disabled: !(tab() && tab().code), fn: () => { const x = tab(); if (x && x.code) x.code.openFind(true); } },
          { label: t('menu.findInFiles'), key: 'Ctrl+Shift+F', fn: () => A.findInFiles() },
          { label: t('menu.gotoDecl'), key: 'Ctrl+B', disabled: !(tab() && tab().code), fn: () => { const x = tab(); if (x && x.code) x.code.gotoDecl(); } }
        ]],
        ['menu.view', [
          { label: 'Project', key: 'Alt+1', fn: () => document.getElementById('btnProject').click() },
          { label: 'Logcat', fn: () => CC.tools.toggle('logcat') },
          { label: 'Build', fn: () => CC.tools.toggle('build') },
          { label: 'Problems', fn: () => CC.tools.toggle('problems') },
          { label: 'Terminal', fn: () => CC.tools.toggle('terminal') },
          { label: 'Running Devices', fn: () => CC.tools.toggle('running') },
          { label: 'Device Manager', fn: () => CC.tools.toggle('devices') },
          '-',
          { label: t('menu.fontBigger'), key: 'Ctrl++', fn: () => CC.editorFont.set(CC.editorFont.size + 1) },
          { label: t('menu.fontSmaller'), key: 'Ctrl+-', fn: () => CC.editorFont.set(CC.editorFont.size - 1) },
          { label: t('menu.fontReset') + ` (${CC.editorFont.size}px)`, key: 'Ctrl+0', fn: () => CC.editorFont.set(13) },
          { label: (CC.editorFont.ghost ? '✓ ' : '') + t('menu.ghost'), fn: () => CC.editorFont.setGhost(!CC.editorFont.ghost) },
          '-',
          { label: t('menu.toggleToolbar'), fn: () => APP.toggleChrome('toolbar') },
          { label: t('menu.focusMode'), key: 'Ctrl+Shift+F12', fn: () => APP.focusMode() },
          { label: t('menu.fullscreen'), key: 'F11', fn: () => APP.fullscreen() },
          { label: t('menu.resetLayout'), fn: () => APP.resetLayout() },
          '-',
          { label: t('menu.toggleTheme'), fn: () => CC.theme.toggle() }
        ]],
        ['menu.build', [
          { label: t('build.validate'), key: 'Ctrl+F9', fn: () => CC.device.make() },
          { label: t('build.prepareApk'), fn: () => CC.device.buildApk() },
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
          { label: t('menu.gettingStarted'), fn: () => APP.onboarding(true) },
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
      // wąski ekran: jedno menu „☰” zamiast paska
      const burger = h('button', { class: 'menu-btn menu-burger', title: 'Menu', html: '☰' });
      burger.addEventListener('click', e => {
        const r = burger.getBoundingClientRect();
        const all = [];
        APP.menus().forEach(([key, items], i) => {
          if (i) all.push('-');
          all.push({ label: '▸ ' + t(key), disabled: true });
          items.forEach(it => all.push(it));
        });
        CC.ui.menu(r.left, r.bottom + 2, all);
        e.stopPropagation();
      });
      bar.appendChild(burger);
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
        h('button', { class: 'icon-btn', title: t('build.validate') + ' (Ctrl+F9)', html: icon('hammer', 16), onclick: () => CC.device.make() }),
        h('button', { class: 'icon-btn', title: t('menu.exportZip'), html: icon('download', 16), onclick: () => CC.exporter.exportDialog() }),
        h('span', { class: 'tb-sep' }),
        APP.langSwitch(),
        h('button', { class: 'icon-btn', id: 'btnTheme', title: t('theme.toggle'), onclick: () => CC.theme.toggle() })
      );
      CC.theme.apply();
    },

    /** Pokaż/ukryj elementy interfejsu. */
    toggleChrome(part) {
      const st = CC.util.store.get('cc.chrome', {});
      st[part] = !st[part];
      CC.util.store.set('cc.chrome', st);
      APP.applyChrome();
    },
    applyChrome() {
      const st = CC.util.store.get('cc.chrome', {});
      document.body.classList.toggle('no-toolbar', !!st.toolbar);
      document.body.classList.toggle('focus-mode', !!st.focus);
      requestAnimationFrame(() => { CC.emulator.fit && CC.emulator.fit(); const tb = CC.tabs.current(); if (tb && tb.layout) tb.layout.canvas.applyZoom(); });
    },
    /** Tryb skupienia: tylko edytor (bez paneli bocznych i dolnych). */
    focusMode() {
      const st = CC.util.store.get('cc.chrome', {});
      st.focus = !st.focus;
      CC.util.store.set('cc.chrome', st);
      const left = document.getElementById('leftPanel');
      if (st.focus) {
        st.prev = { left: !left.classList.contains('hidden'), right: CC.tools.rightOpen, bottom: CC.tools.bottomOpen };
        if (!left.classList.contains('hidden')) document.getElementById('btnProject').click();
        CC.tools.rightOpen = false; CC.tools.bottomOpen = false; CC.tools.apply();
      } else if (st.prev) {
        if (st.prev.left && left.classList.contains('hidden')) document.getElementById('btnProject').click();
        CC.tools.rightOpen = st.prev.right; CC.tools.bottomOpen = st.prev.bottom; CC.tools.apply();
      }
      CC.util.store.set('cc.chrome', st);
      APP.applyChrome();
    },
    fullscreen() {
      if (document.fullscreenElement) document.exitFullscreen();
      else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
    },
    resetLayout() {
      ['cc.chrome', 'cc.le.collapsed', 'cc.leftHidden', 'cc.size.left', 'cc.size.right', 'cc.size.bottom', 'cc.tool.rightOpen', 'cc.tool.bottomOpen'].forEach(k => CC.util.store.set(k, null));
      try { Object.keys(localStorage).filter(k => /^cc\.(size|split)/.test(k)).forEach(k => localStorage.removeItem(k)); } catch { /* */ }
      location.reload();
    },

    /** Jak zacząć – krótki przewodnik (pierwsze uruchomienie lub Pomoc). */
    onboarding(force) {
      if (!force && CC.util.store.get('cc.onboarded', false)) return;
      const steps = ['1', '2', '3', '4', '5'].map(n => h('li', null, h('b', null, t('ob.s' + n + '.t')), h('span', null, t('ob.s' + n + '.d'))));
      const body = h('div', { class: 'onboarding' },
        h('img', { src: 'assets/icons/logo.svg', width: 64, height: 64, alt: '' }),
        h('h2', { class: 'brand-title' }, 'CappyCoder ', h('span', { class: 'brand-android' }, 'Android')),
        h('p', null, t('ob.intro')),
        h('ol', null, ...steps),
        h('p', { class: 'hint' }, t('ob.tip')));
      CC.ui.dialog({ title: t('ob.title'), body, wide: true, buttons: [{ label: t('menu.newProject'), onClick: () => CC.actions.newProject() }, { label: t('ob.start'), primary: true }], onClose: () => CC.util.store.set('cc.onboarded', true) });
    },

    /** Przełącznik języka: PL | EN zawsze widoczne, pozostałe (DE/ES/UK) w rozwijanym menu. */
    langSwitch() {
      const seg = h('div', { class: 'lang-switch', role: 'group', 'aria-label': 'Language' });
      const NAMES = { pl: 'Polski', en: 'English', de: 'Deutsch', es: 'Español', uk: 'Українська' };
      const cur = CC.i18n.lang;
      const btn = (l, label, cls) => {
        const b = h('button', { class: 'lang-btn' + (cur === l ? ' on' : '') + (cls ? ' ' + cls : ''), 'aria-pressed': String(cur === l), title: NAMES[l] || '' }, label || l.toUpperCase());
        b.addEventListener('click', () => CC.i18n.set(l));
        return b;
      };
      seg.append(btn('pl'), h('span', { class: 'lang-sep' }, '|'), btn('en'), h('span', { class: 'lang-sep' }, '|'));
      const extra = ['de', 'es', 'uk'].filter(l => CC.i18nDicts[l]);
      const more = h('button', { class: 'lang-btn lang-more' + (extra.includes(cur) ? ' on' : ''), title: 'Deutsch · Español · Українська', 'aria-haspopup': 'menu' }, (extra.includes(cur) ? cur.toUpperCase() : '•••') + ' ▾');
      more.addEventListener('click', e => {
        const r = more.getBoundingClientRect();
        CC.ui.menu(r.left, r.bottom + 2, extra.map(l => ({ label: (cur === l ? '✓ ' : '') + l.toUpperCase() + ' – ' + NAMES[l], fn: () => CC.i18n.set(l) })));
        e.stopPropagation();
      });
      seg.appendChild(more);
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
        else if (e.altKey && e.key === '1') { e.preventDefault(); document.getElementById('btnProject').click(); }
        else if (mod && e.shiftKey && (e.key === 'o' || e.key === 'O')) { e.preventDefault(); CC.actions.myProjects(); }
        else if (mod && e.shiftKey && (e.key === 'f' || e.key === 'F') && !e.target.closest('.ce')) { e.preventDefault(); CC.actions.findInFiles(); }
        else if (mod && e.shiftKey && e.key === 'F12') { e.preventDefault(); APP.focusMode(); }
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
      // na telefonie: bez ramki urządzenia, rozmiar = ekran przeglądarki
      const native = window.innerWidth < 900;
      host.classList.toggle('native', native);
      const fitNative = () => {
        if (!native) return;
        const tb = host.querySelector('.emu-toolbar');
        const foot = host.querySelector('.footer');
        CC.emulator.nativeSize = { w: window.innerWidth, h: Math.max(320, window.innerHeight - (tb ? tb.offsetHeight : 0) - (foot ? foot.offsetHeight : 0)) };
        CC.emulator.applyDevice();
      };
      CC.emulator.device = native ? 'medium' : (window.innerWidth > 1300 ? 'tablet' : 'medium');
      fitNative();
      window.addEventListener('resize', fitNative);
      CC.emulator.applyDevice();
      CC.emulator.state.realSensors = false;
      host.querySelector('.phone-start').addEventListener('click', () => {
        host.querySelector('.phone-start').remove();
        CC.emulator.toggleRealSensors();
        CC.emulator.run();
      });
    },

    async start() {
      CC.theme.apply();
      document.documentElement.lang = CC.i18n.lang;
      CC.i18n.apply(document);
      const hash = location.hash;
      if (hash.startsWith('#run=')) { APP.phoneMode(hash.slice(5)); return; }
      await CC.project.init();
      CC.projectTree.init(document.getElementById('projectTree'));
      CC.tabs.init(document.getElementById('tabBar'), document.getElementById('editorHost'));
      CC.emulator.init(document.getElementById('paneRunning'));
      CC.tools.init();
      CC.wings.init();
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
      CC.bus.emit('logcat', { level: 'I', tag: 'CappyCoder', msg: 'CappyCoder Android ready · Kotlin ' + CC.versions.kotlin, pid: 0, time: new Date() });
      const btnProject = document.getElementById('btnProject');
      const left = document.getElementById('leftPanel');
      if (CC.util.store.get('cc.leftHidden', false) || window.innerWidth <= 820) { left.classList.add('hidden'); btnProject.classList.remove('on'); }
      btnProject.addEventListener('click', () => {
        left.classList.toggle('hidden');
        btnProject.classList.toggle('on', !left.classList.contains('hidden'));
        CC.util.store.set('cc.leftHidden', left.classList.contains('hidden'));
        const tab = CC.tabs.current(); if (tab && tab.layout) requestAnimationFrame(() => tab.layout.canvas.applyZoom());
      });
      document.getElementById('emptyNewActivity').addEventListener('click', CC.actions.newActivity);
      APP.applyChrome();
      setTimeout(() => APP.onboarding(false), 600);
      document.getElementById('emptyRun').addEventListener('click', CC.actions.run);
    }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', APP.start);
  else APP.start();
})();
