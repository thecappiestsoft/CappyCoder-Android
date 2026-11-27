/*
 * ui/toolWindows.js – okna narzędziowe: Logcat, Build, Problems, Terminal (dolne)
 * oraz Running Devices i Device Manager (prawe).
 */
(function () {
  'use strict';
  const CC = window.CC;
  const { h, icon } = CC.util;
  const t = (k, p) => CC.t(k, p);

  const TW = CC.tools = {
    bottom: CC.util.store.get('cc.tool.bottom', 'logcat'),
    bottomOpen: CC.util.store.get('cc.tool.bottomOpen', true),
    right: CC.util.store.get('cc.tool.right', 'running'),
    rightOpen: CC.util.store.get('cc.tool.rightOpen', window.innerWidth >= 1500),
    logs: [],
    logFilter: '',
    logLevel: 'V',

    init() {
      TW.bottomEl = document.getElementById('bottomPanel');
      TW.rightEl = document.getElementById('rightPanel');
      TW.panes = {
        logcat: document.getElementById('paneLogcat'),
        build: document.getElementById('paneBuild'),
        problems: document.getElementById('paneProblems'),
        terminal: document.getElementById('paneTerminal'),
        running: document.getElementById('paneRunning'),
        devices: document.getElementById('paneDevices')
      };
      document.querySelectorAll('[data-tool]').forEach(b => b.addEventListener('click', () => TW.toggle(b.dataset.tool)));
      TW.buildLogcat();
      TW.buildBuild();
      TW.buildProblems();
      TW.buildTerminal();
      TW.buildDevices();
      CC.bus.on('logcat', TW.addLog);
      CC.bus.on('build:output', TW.showBuild);
      CC.bus.on('build:failed', errors => {
        TW.showBuild({ ok: false, errors: errors.length, warnings: 0, lines: [{ s: '> Task :app:compileDebugKotlin FAILED', cls: 'error' }, ...errors.map(e => ({ s: `e: file:///${e.path}:${e.line} ${e.message}`, cls: 'error' })), { s: 'BUILD FAILED', cls: 'error' }] });
        TW.show('build');
      });
      CC.bus.on('problems', TW.renderProblems);
      CC.bus.on('ui:showTool', TW.show);
      CC.bus.on('devices:changed', TW.renderDevices);
      CC.bus.on('lang', () => { TW.buildLogcat(true); TW.renderProblems(CC.lint.last || []); TW.renderDevices(); TW.buildTerminal(true); });
      TW.apply();
      TW.initResizers();
    },

    apply() {
      Object.entries(TW.panes).forEach(([k, el]) => {
        if (!el) return;
        const isBottom = ['logcat', 'build', 'problems', 'terminal'].includes(k);
        el.classList.toggle('hidden', isBottom ? k !== TW.bottom : k !== TW.right);
      });
      TW.bottomEl.classList.toggle('hidden', !TW.bottomOpen);
      TW.rightEl.classList.toggle('hidden', !TW.rightOpen);
      document.querySelectorAll('[data-tool]').forEach(b => {
        const k = b.dataset.tool;
        const isBottom = ['logcat', 'build', 'problems', 'terminal'].includes(k);
        b.classList.toggle('on', isBottom ? (TW.bottomOpen && TW.bottom === k) : (TW.rightOpen && TW.right === k));
      });
      CC.util.store.set('cc.tool.bottom', TW.bottom);
      CC.util.store.set('cc.tool.bottomOpen', TW.bottomOpen);
      CC.util.store.set('cc.tool.right', TW.right);
      CC.util.store.set('cc.tool.rightOpen', TW.rightOpen);
      requestAnimationFrame(() => { CC.emulator.fit && CC.emulator.fit(); const tab = CC.tabs.current(); if (tab && tab.layout) tab.layout.canvas.applyZoom(); });
    },

    toggle(name) {
      const isBottom = ['logcat', 'build', 'problems', 'terminal'].includes(name);
      if (isBottom) { if (TW.bottomOpen && TW.bottom === name) TW.bottomOpen = false; else { TW.bottom = name; TW.bottomOpen = true; } }
      else { if (TW.rightOpen && TW.right === name) TW.rightOpen = false; else { TW.right = name; TW.rightOpen = true; } }
      TW.apply();
    },

    show(name) {
      const isBottom = ['logcat', 'build', 'problems', 'terminal'].includes(name);
      if (isBottom) { TW.bottom = name; TW.bottomOpen = true; } else { TW.right = name; TW.rightOpen = true; }
      TW.apply();
    },

    initResizers() {
      const drag = (handle, target, axis, min, key) => {
        const saved = CC.util.store.get(key, null);
        if (saved) target.style[axis === 'y' ? 'height' : 'width'] = saved + 'px';
        handle.addEventListener('pointerdown', e => {
          e.preventDefault();
          const start = axis === 'y' ? e.clientY : e.clientX;
          const size = axis === 'y' ? target.offsetHeight : target.offsetWidth;
          document.body.classList.add('resizing');
          const move = ev => {
            const d = (axis === 'y' ? start - ev.clientY : start - ev.clientX);
            const v = Math.max(min, size + d);
            target.style[axis === 'y' ? 'height' : 'width'] = v + 'px';
            CC.emulator.fit && CC.emulator.fit();
          };
          const up = () => {
            window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
            document.body.classList.remove('resizing');
            CC.util.store.set(key, axis === 'y' ? target.offsetHeight : target.offsetWidth);
            const tab = CC.tabs.current(); if (tab && tab.layout) tab.layout.canvas.applyZoom();
          };
          window.addEventListener('pointermove', move);
          window.addEventListener('pointerup', up);
        });
      };
      drag(document.getElementById('bottomResizer'), TW.bottomEl, 'y', 90, 'cc.size.bottom');
      drag(document.getElementById('rightResizer'), TW.rightEl, 'x', 260, 'cc.size.right');
      const left = document.getElementById('leftPanel');
      const lr = document.getElementById('leftResizer');
      const savedL = CC.util.store.get('cc.size.left', null);
      if (savedL) left.style.width = savedL + 'px';
      lr.addEventListener('pointerdown', e => {
        e.preventDefault();
        const start = e.clientX, size = left.offsetWidth;
        document.body.classList.add('resizing');
        const move = ev => { left.style.width = Math.max(150, size + ev.clientX - start) + 'px'; };
        const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); document.body.classList.remove('resizing'); CC.util.store.set('cc.size.left', left.offsetWidth); };
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', up);
      });
    },

    /* ---------- Logcat ---------- */
    buildLogcat(keep) {
      const pane = TW.panes.logcat;
      pane.innerHTML = '';
      const filter = h('input', { class: 'search-input', type: 'search', placeholder: t('logcat.filter'), value: TW.logFilter });
      filter.addEventListener('input', () => { TW.logFilter = filter.value; TW.renderLogs(); });
      const level = h('select', { class: 'cc-select tiny' });
      [['V', 'Verbose'], ['D', 'Debug'], ['I', 'Info'], ['W', 'Warn'], ['E', 'Error']].forEach(([v, l]) => level.appendChild(h('option', { value: v }, l)));
      level.value = TW.logLevel;
      level.onchange = () => { TW.logLevel = level.value; TW.renderLogs(); };
      pane.append(
        h('div', { class: 'pane-bar' }, filter, level,
          h('button', { class: 'icon-btn', title: t('logcat.clear'), html: icon('trash', 14), onclick: () => { TW.logs = []; TW.renderLogs(); } })),
        TW.logList = h('div', { class: 'log-list mono' }));
      if (keep) TW.renderLogs();
    },

    addLog(entry) {
      TW.logs.push(entry);
      if (TW.logs.length > 3000) TW.logs.splice(0, 500);
      if (TW.matchLog(entry)) {
        TW.logList.appendChild(TW.logRow(entry));
        const atBottom = TW.logList.scrollHeight - TW.logList.scrollTop - TW.logList.clientHeight < 60;
        if (atBottom) TW.logList.scrollTop = TW.logList.scrollHeight;
      }
      if (entry.level === 'E' && entry.tag === 'AndroidRuntime') TW.show('logcat');
    },

    matchLog(e) {
      const order = 'VDIWEA';
      if (order.indexOf(e.level) < order.indexOf(TW.logLevel)) return false;
      const f = TW.logFilter.trim();
      if (!f) return true;
      return f.split(/\s+/).every(part => {
        const m = /^(tag|level|package|message):(.*)$/.exec(part);
        if (m) {
          if (m[1] === 'tag') return e.tag.toLowerCase().includes(m[2].toLowerCase());
          if (m[1] === 'level') return order.indexOf(e.level) >= order.indexOf(m[2].toUpperCase()[0]);
          if (m[1] === 'message') return e.msg.toLowerCase().includes(m[2].toLowerCase());
          return true;
        }
        return (e.tag + ' ' + e.msg).toLowerCase().includes(part.toLowerCase());
      });
    },

    logRow(e) {
      const time = e.time.toTimeString().slice(0, 8) + '.' + String(e.time.getMilliseconds()).padStart(3, '0');
      const row = h('div', { class: 'log-row lv-' + e.level },
        h('span', { class: 'log-time' }, time),
        h('span', { class: 'log-pid' }, String(e.pid || '')),
        h('span', { class: 'log-tag' }, e.tag),
        h('span', { class: 'log-lv' }, e.level),
        h('span', { class: 'log-msg' }, e.msg));
      const m = /\((\w+\.kt):(\d+)\)/.exec(e.msg);
      if (m) {
        row.classList.add('link');
        row.addEventListener('click', () => { const p = CC.project.kotlinFiles().find(f => f.endsWith('/' + m[1])); if (p) CC.tabs.goto(p, +m[2], 1); });
      }
      return row;
    },

    renderLogs() {
      TW.logList.innerHTML = '';
      const frag = document.createDocumentFragment();
      TW.logs.filter(TW.matchLog).forEach(e => frag.appendChild(TW.logRow(e)));
      TW.logList.appendChild(frag);
      TW.logList.scrollTop = TW.logList.scrollHeight;
    },

    /* ---------- Build ---------- */
    buildBuild() {
      const pane = TW.panes.build;
      pane.innerHTML = '';
      pane.append(h('div', { class: 'pane-bar' },
        h('button', { class: 'btn small', onclick: () => CC.device.make() }, icon('hammer', 13), ' ', 'Make Project'),
        h('button', { class: 'btn small', onclick: () => CC.device.buildApk() }, icon('build', 13), ' ', 'Build APK'),
        TW.buildStatus = h('span', { class: 'build-status' }, '')),
        TW.buildList = h('div', { class: 'log-list mono' }, h('div', { class: 'dim' }, t('build.hint'))));
    },

    showBuild(res) {
      TW.buildList.innerHTML = '';
      res.lines.forEach(l => {
        const row = h('div', { class: 'build-line ' + (l.cls || '') }, l.s);
        const m = /file:\/\/\/(?:[^/]+\/)?(app\/[^:]+|[\w./-]+):(\d+)/.exec(l.s);
        if (m && CC.project.exists(m[1])) { row.classList.add('link'); row.addEventListener('click', () => CC.tabs.goto(m[1], +m[2], 1)); }
        TW.buildList.appendChild(row);
      });
      TW.buildStatus.textContent = res.ok ? t('build.ok', { w: res.warnings }) : t('build.failed', { e: res.errors });
      TW.buildStatus.className = 'build-status ' + (res.ok ? 'ok' : 'error');
    },

    /* ---------- Problems ---------- */
    buildProblems() {
      TW.panes.problems.innerHTML = '';
      TW.problemsList = h('div', { class: 'problems-list' });
      TW.panes.problems.append(h('div', { class: 'pane-bar' }, h('button', { class: 'btn small', onclick: () => CC.lint.run() }, icon('sync', 13), ' ', t('problems.refresh')), TW.problemsCount = h('span', { class: 'dim' })), TW.problemsList);
    },

    renderProblems(list) {
      if (!TW.problemsList) return;
      TW.problemsList.innerHTML = '';
      const byFile = {};
      list.forEach(p => (byFile[p.path] = byFile[p.path] || []).push(p));
      const errs = list.filter(p => p.severity === 'error').length;
      TW.problemsCount.textContent = t('problems.count', { e: errs, w: list.length - errs });
      const badge = document.getElementById('problemsBadge');
      if (badge) { badge.textContent = errs ? String(errs) : ''; badge.classList.toggle('hidden', !errs); }
      if (!list.length) { TW.problemsList.appendChild(h('div', { class: 'empty' }, t('problems.none'))); return; }
      Object.entries(byFile).forEach(([path, ps]) => {
        TW.problemsList.appendChild(h('div', { class: 'prob-file' }, h('span', { class: 'pt-ic', html: CC.projectTree.fileIcon(path) }), CC.util.basename(path), h('span', { class: 'dim' }, ` ${CC.util.dirname(path)} · ${ps.length}`)));
        ps.sort((a, b) => a.line - b.line).forEach(p => {
          const row = h('div', { class: 'prob-row ' + p.severity }, h('span', { class: 'prob-ic' }, p.severity === 'error' ? '●' : '▲'), h('span', null, p.message), h('span', { class: 'dim' }, ` :${p.line}`));
          row.addEventListener('click', () => CC.tabs.goto(path, p.line, 1));
          TW.problemsList.appendChild(row);
        });
      });
    },

    /* ---------- Terminal (symulowany) ---------- */
    buildTerminal(keep) {
      const pane = TW.panes.terminal;
      const prev = keep && TW.termOut ? TW.termOut.innerHTML : null;
      pane.innerHTML = '';
      TW.termOut = h('div', { class: 'term-out mono' });
      const input = h('input', { class: 'term-in mono', spellcheck: 'false', placeholder: t('term.placeholder') });
      pane.append(TW.termOut, h('div', { class: 'term-line mono' }, h('span', { class: 'term-ps' }, `${CC.project.data ? CC.project.data.name.replace(/\s/g, '') : 'app'} $`), input));
      if (prev) TW.termOut.innerHTML = prev; else TW.termPrint(t('term.welcome'));
      TW.termHist = TW.termHist || [];
      let hi = -1;
      input.addEventListener('keydown', e => {
        if (e.key === 'Enter') { const c = input.value; input.value = ''; TW.termHist.unshift(c); hi = -1; TW.termRun(c); }
        if (e.key === 'ArrowUp') { hi = Math.min(TW.termHist.length - 1, hi + 1); input.value = TW.termHist[hi] || ''; e.preventDefault(); }
        if (e.key === 'ArrowDown') { hi = Math.max(-1, hi - 1); input.value = hi < 0 ? '' : TW.termHist[hi]; e.preventDefault(); }
      });
    },

    termPrint(s, cls) { TW.termOut.appendChild(h('div', { class: cls || '' }, s)); TW.termOut.scrollTop = TW.termOut.scrollHeight; },

    termRun(cmd) {
      TW.termPrint('$ ' + cmd, 'dim');
      const [c, ...args] = cmd.trim().split(/\s+/);
      const P = CC.project;
      switch (c) {
        case '': return;
        case 'help': TW.termPrint(t('term.help')); return;
        case 'clear': TW.termOut.innerHTML = ''; return;
        case 'ls': {
          const dir = (args[0] || '').replace(/\/$/, '');
          const set = new Set();
          P.paths().forEach(p => { if (!dir || p.startsWith(dir + '/')) set.add(p.slice(dir ? dir.length + 1 : 0).split('/')[0]); });
          TW.termPrint([...set].sort().join('  ') || t('term.noFiles'));
          return;
        }
        case 'cat': { const p = args[0]; TW.termPrint(P.exists(p) ? P.get(p) : `cat: ${p}: No such file`); return; }
        case 'tree': TW.termPrint(P.paths().join('\n')); return;
        case './gradlew': case 'gradlew': case 'gradle':
          if (/assemble|build/.test(args.join(' '))) { const ok = CC.device.make(); TW.termPrint(ok ? 'BUILD SUCCESSFUL – ' + t('build.simNote') : 'BUILD FAILED', ok ? 'ok' : 'error'); if (ok) TW.termPrint(t('term.apkHint')); }
          else if (/lint|check/.test(args.join(' '))) { const n = CC.lint.run().length; TW.termPrint(`Lint: ${n} issue(s)`); TW.show('problems'); }
          else TW.termPrint('Tasks: assembleDebug, build, lint, check');
          return;
        case 'adb':
          if (args[0] === 'devices') {
            TW.termPrint('List of devices attached');
            TW.termPrint(`emulator-5554\tdevice (${CC.emulator.deviceName()})`);
            CC.device.usbDevices.forEach(d => TW.termPrint(`${d.serialNumber || 'usb'}\tdevice (${CC.device.label(d)})`));
          } else if (args[0] === 'logcat') TW.show('logcat');
          else if (args[0] === 'install') TW.termPrint(t('term.apkHint'));
          else TW.termPrint('adb devices | adb logcat | adb install');
          return;
        case 'run': CC.actions.run(); return;
        case 'export': CC.exporter.exportZip(); return;
        default: TW.termPrint(`${c}: ${t('term.unknown')}`, 'error');
      }
    },

    /* ---------- Device Manager ---------- */
    buildDevices() { TW.renderDevices(); },

    renderDevices() {
      const pane = TW.panes.devices;
      if (!pane) return;
      pane.innerHTML = '';
      pane.appendChild(h('div', { class: 'panel-head' }, h('span', { class: 'panel-title' }, t('dm.title'))));
      const body = h('div', { class: 'dm-body' });
      pane.appendChild(body);
      body.appendChild(h('div', { class: 'dm-sec' }, t('dm.virtual')));
      CC.DEVICES.forEach(d => {
        body.appendChild(h('div', { class: 'dm-row' },
          h('span', { html: icon(d.w > 700 ? 'tablet' : 'phone', 18) }),
          h('div', { class: 'dm-info' }, h('b', null, d.name), h('span', { class: 'dim' }, `API ${d.api} · ${d.w}×${d.h} dp`)),
          h('button', { class: 'icon-btn', title: t('run.run'), html: icon('run', 14), onclick: () => { CC.emulator.device = d.id; CC.util.store.set('cc.emu.device', d.id); CC.emulator.buildToolbar(); CC.emulator.applyDevice(); TW.show('running'); CC.actions.run(); } })));
      });
      body.appendChild(h('div', { class: 'dm-sec' }, t('dm.physical')));
      if (!CC.device.usbDevices.length) body.appendChild(h('div', { class: 'dim pad' }, t('dm.none')));
      CC.device.usbDevices.forEach(d => body.appendChild(h('div', { class: 'dm-row' },
        h('span', { html: icon('usb', 18) }),
        h('div', { class: 'dm-info' }, h('b', null, CC.device.label(d)), h('span', { class: 'dim' }, 'USB · ADB')),
        h('button', { class: 'icon-btn', title: t('dm.details'), html: icon('info', 14), onclick: () => CC.device.deviceDialog(d) }))));
      body.append(
        h('button', { class: 'btn wide', onclick: () => CC.device.connectUsb() }, icon('usb', 14), ' ', t('dm.pairUsb')),
        h('button', { class: 'btn wide', onclick: () => CC.device.sharePreview() }, icon('share', 14), ' ', t('dm.phoneLink')),
        h('p', { class: 'hint pad' }, CC.device.supported() ? t('dm.usbHint') : t('dev.usbUnsupported')));
    }
  };
})();
