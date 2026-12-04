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
      CC.bus.emit('tools:changed');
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
        h('button', { class: 'btn small', title: t('build.validateTip'), onclick: () => CC.device.make() }, icon('hammer', 13), ' ', t('build.validate')),
        h('button', { class: 'btn small', title: t('build.prepareApkTip'), onclick: () => CC.device.buildApk() }, icon('build', 13), ' ', t('build.prepareApk')),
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
      TW.problemsScope = TW.problemsScope || 'all';
      const scopeSel = h('select', { class: 'cc-select small' }, h('option', { value: 'all' }, t('problems.scopeAll')), h('option', { value: 'file' }, t('problems.scopeFile')), h('option', { value: 'errors' }, t('problems.scopeErrors')));
      scopeSel.value = TW.problemsScope;
      scopeSel.addEventListener('change', () => { TW.problemsScope = scopeSel.value; TW.renderProblems(CC.lint.last || []); });
      TW.fixBtn = h('button', { class: 'btn small primary hidden', title: 'Alt+Enter', onclick: () => { const n = CC.lint.fixAllImports(); CC.ui.toast(t('status.importsFixed', { n })); } }, icon('wand', 13), ' ', t('problems.fixImports'));
      TW.panes.problems.append(h('div', { class: 'pane-bar' },
        h('button', { class: 'btn small', onclick: () => CC.lint.run() }, icon('sync', 13), ' ', t('problems.refresh')),
        scopeSel, TW.fixBtn, TW.problemsCount = h('span', { class: 'dim' })), TW.problemsList);
      CC.bus.on('tab:active', () => { if (TW.problemsScope === 'file') TW.renderProblems(CC.lint.last || []); });
    },

    renderProblems(list) {
      if (!TW.problemsList) return;
      TW.problemsList.innerHTML = '';
      const all = list;
      const errs = all.filter(p => p.severity === 'error').length;
      const fixable = all.filter(p => p.fix === 'import').length;
      if (TW.fixBtn) { TW.fixBtn.classList.toggle('hidden', !fixable); TW.fixBtn.lastChild.textContent = ' ' + t('problems.fixImports') + ` (${fixable})`; }
      if (TW.problemsScope === 'file') list = list.filter(p => p.path === CC.tabs.active);
      if (TW.problemsScope === 'errors') list = list.filter(p => p.severity === 'error');
      const byFile = {};
      list.forEach(p => (byFile[p.path] = byFile[p.path] || []).push(p));
      const st = CC.lint.stats || {};
      TW.problemsCount.textContent = t('problems.count', { e: errs, w: all.length - errs }) + (st.files ? ' · ' + t('problems.scanned', { f: st.files, r: st.rules || 0 }) : '');
      const badge = document.getElementById('problemsBadge');
      if (badge) { badge.textContent = errs ? String(errs) : ''; badge.classList.toggle('hidden', !errs); }
      if (!list.length) { TW.problemsList.appendChild(h('div', { class: 'empty' }, t('problems.none'))); return; }
      Object.entries(byFile).forEach(([path, ps]) => {
        TW.problemsList.appendChild(h('div', { class: 'prob-file' }, h('span', { class: 'pt-ic', html: CC.projectTree.fileIcon(path) }), CC.util.basename(path), h('span', { class: 'dim' }, ` ${CC.util.dirname(path)} · ${ps.length}`)));
        ps.sort((a, b) => a.line - b.line).forEach(p => {
          const row = h('div', { class: 'prob-row ' + p.severity }, h('span', { class: 'prob-ic' }, p.severity === 'error' ? '●' : '▲'), h('span', null, p.message), h('span', { class: 'dim' }, ` :${p.line}`),
            p.fix === 'import' ? h('button', { class: 'mini-btn fix', title: t('problems.fixOne'), html: icon('wand', 12), onclick: ev => { ev.stopPropagation(); CC.lint.fixAllImports(path); } }) : null);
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
      TW.termPs = h('span', { class: 'term-ps' });
      pane.append(TW.termOut, h('div', { class: 'term-line mono' }, TW.termPs, input));
      TW.updatePrompt();
      if (prev) TW.termOut.innerHTML = prev; else TW.termPrint(t('term.welcome'));
      TW.termHist = TW.termHist || [];
      let hi = -1;
      input.addEventListener('keydown', e => {
        if (e.key === 'Tab') {
          e.preventDefault();
          const v = input.value;
          const parts = v.split(/\s+/);
          const last = parts[parts.length - 1];
          let cands;
          if (parts.length === 1) cands = ['help', 'clear', 'ls', 'cd', 'pwd', 'cat', 'tree', './gradlew', 'adb', 'git', 'run', 'export', 'echo', 'whoami', 'date'].filter(x => x.startsWith(last));
          else if (/gradlew|gradle/.test(parts[0])) cands = ['assembleDebug', 'build', 'test', 'lint', 'check', 'clean', 'tasks', 'installDebug'].filter(x => x.startsWith(last));
          else if (parts[0] === 'git') cands = ['status', 'init', 'log', 'add', 'commit', 'diff'].filter(x => x.startsWith(last));
          else if (parts[0] === 'adb') cands = ['devices', 'logcat', 'install', 'shell'].filter(x => x.startsWith(last));
          else {
            const base = TW.cwd ? TW.cwd + '/' : '';
            const full = base + last;
            const dir = full.includes('/') ? full.slice(0, full.lastIndexOf('/') + 1) : '';
            const set = new Set();
            CC.project.paths().forEach(p => { if (p.startsWith(full)) { const rest = p.slice(dir.length); const seg = rest.split('/')[0]; set.add(dir.slice(base.length) + seg + (rest.includes('/') ? '/' : '')); } });
            cands = [...set];
          }
          if (cands.length === 1) { parts[parts.length - 1] = cands[0] + (cands[0].endsWith('/') ? '' : ' '); input.value = parts.join(' '); }
          else if (cands.length > 1) {
            let pre = cands[0];
            cands.forEach(c => { while (!c.startsWith(pre)) pre = pre.slice(0, -1); });
            parts[parts.length - 1] = pre; input.value = parts.join(' ');
            TW.termPrint(cands.join('   '), 'dim');
          }
          return;
        }
        if (e.key === 'Enter') { const c = input.value; input.value = ''; TW.termHist.unshift(c); hi = -1; TW.termRun(c); TW.updatePrompt(); }
        if (e.key === 'ArrowUp') { hi = Math.min(TW.termHist.length - 1, hi + 1); input.value = TW.termHist[hi] || ''; e.preventDefault(); }
        if (e.key === 'ArrowDown') { hi = Math.max(-1, hi - 1); input.value = hi < 0 ? '' : TW.termHist[hi]; e.preventDefault(); }
      });
    },

    updatePrompt() {
      if (!TW.termPs) return;
      const name = CC.project.data ? CC.project.data.name.replace(/\s/g, '') : 'app';
      TW.termPs.textContent = `${name}${TW.cwd ? '/' + TW.cwd : ''} $`;
    },

    resolvePath(p) {
      if (!p) return TW.cwd || '';
      let parts = (p.startsWith('/') || p.startsWith('~') ? [] : (TW.cwd ? TW.cwd.split('/') : []));
      p.replace(/^[~/]+/, '').split('/').forEach(seg => { if (!seg || seg === '.') return; if (seg === '..') parts.pop(); else parts.push(seg); });
      return parts.join('/');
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
        case 'pwd': TW.termPrint('/home/student/' + (P.data ? P.data.name.replace(/\s/g, '') : 'app') + (TW.cwd ? '/' + TW.cwd : '')); return;
        case 'cd': {
          const target = TW.resolvePath(args[0] || '~');
          if (target && !P.paths().some(p => p.startsWith(target + '/'))) { TW.termPrint(`cd: ${args[0]}: No such directory`, 'error'); return; }
          TW.cwd = target;
          return;
        }
        case 'echo': TW.termPrint(args.join(' ')); return;
        case 'whoami': TW.termPrint('student'); return;
        case 'date': TW.termPrint(new Date().toString()); return;
        case 'git': {
          const sub = args[0];
          if (sub === 'status') {
            TW.termPrint('On branch main');
            const changed = P.paths().filter(p => !/^(gradle|\.idea)/.test(p)).slice(0, 12);
            TW.termPrint(t('term.gitUntracked'));
            changed.forEach(p => TW.termPrint('\t' + p, 'error'));
            TW.termPrint(t('term.gitHint'), 'dim');
          } else if (sub === 'init') TW.termPrint('Initialized empty Git repository in /home/student/.git/');
          else if (sub === 'log') TW.termPrint('fatal: your current branch \'main\' does not have any commits yet');
          else TW.termPrint(t('term.gitSim'), 'dim');
          return;
        }
        case 'ls': {
          const dir = TW.resolvePath((args[0] || '').replace(/\/$/, ''));
          const set = new Set();
          P.paths().forEach(p => { if (!dir || p.startsWith(dir + '/')) set.add(p.slice(dir ? dir.length + 1 : 0).split('/')[0]); });
          TW.termPrint([...set].sort().join('  ') || t('term.noFiles'));
          return;
        }
        case 'cat': { const p = TW.resolvePath(args[0]); TW.termPrint(P.exists(p) ? P.get(p) : `cat: ${args[0]}: No such file`); return; }
        case 'tree': TW.termPrint(P.paths().join('\n')); return;
        case './gradlew': case 'gradlew': case 'gradle':
          if (/\btest\b/.test(args.join(' '))) {
            TW.termPrint('> Task :app:testDebugUnitTest');
            const tests = P.paths().filter(p => /\/test\/.*\.kt$/.test(p));
            let n = 0;
            tests.forEach(p => { const m = (P.get(p).match(/@Test/g) || []).length; n += m; TW.termPrint(`${CC.util.basename(p)}: ${m} test(s)`); });
            TW.termPrint(t('term.testSim', { n }), 'dim');
            return;
          }
          if (/clean/.test(args.join(' '))) { CC.tools.logs = []; TW.termPrint('BUILD SUCCESSFUL in 1s'); return; }
          if (/tasks/.test(args.join(' '))) { TW.termPrint('assembleDebug, build, test, lint, check, clean, installDebug'); return; }
          if (/installDebug/.test(args.join(' '))) { CC.actions.run(); TW.termPrint('Installed on emulator-5554 (simulated)'); return; }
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
        case 'export': CC.exporter.exportDialog(); return;
        default: TW.termPrint(`${c}: ${t('term.unknown')}`, 'error');
      }
    },

    /* ---------- Device Manager ---------- */
    createDevice() {
      const name = h('input', { class: 'field', value: 'My Phone' });
      const w = h('input', { class: 'field', type: 'number', min: 240, max: 2000, value: 393 });
      const hh = h('input', { class: 'field', type: 'number', min: 320, max: 2000, value: 852 });
      const api = h('select', { class: 'field' });
      [36, 35, 34, 33, 31, 30, 29, 28, 26, 24].forEach(a => api.appendChild(h('option', { value: a }, 'API ' + a)));
      api.value = 35;
      const radius = h('input', { class: 'field', type: 'number', min: 0, max: 60, value: 32 });
      const preset = h('select', { class: 'field' }, h('option', { value: '' }, '—'), ...[['Galaxy S24', 384, 832], ['iPhone-size 6.1"', 390, 844], ['Pixel 7a', 412, 892], ['Tablet 10"', 800, 1280], ['Wear (round)', 227, 227], ['TV 1080p', 960, 540]].map(([n, a, b]) => h('option', { value: `${a}x${b}` }, n)));
      preset.addEventListener('change', () => { if (!preset.value) return; const [a, b] = preset.value.split('x'); w.value = a; hh.value = b; name.value = preset.options[preset.selectedIndex].text; });
      CC.ui.dialog({
        title: t('dm.create'), body: h('div', { class: 'form' }, h('label', null, t('dm.preset'), preset), h('label', null, t('np.name'), name), h('div', { class: 'form-row2' }, h('label', null, t('dm.width'), w), h('label', null, t('dm.height'), hh)), h('div', { class: 'form-row2' }, h('label', null, 'API', api), h('label', null, t('dm.radius'), radius)), h('p', { class: 'hint' }, t('dm.createHint'))),
        buttons: [{ label: t('dialog.cancel') }, { label: t('dm.createBtn'), primary: true, onClick: () => {
          const d = { id: 'custom' + Date.now().toString(36), name: name.value.trim() || 'Custom', w: Math.max(240, +w.value || 393), h: Math.max(240, +hh.value || 852), radius: Math.max(0, +radius.value || 0), api: +api.value, custom: true };
          CC.DEVICES.push(d);
          CC.saveCustomDevices();
          CC.emulator.device = d.id; CC.util.store.set('cc.emu.device', d.id);
          CC.emulator.buildToolbar(); CC.emulator.applyDevice();
          CC.bus.emit('devices:changed');
          TW.renderDevices();
        } }]
      });
    },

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
          d.custom ? h('button', { class: 'icon-btn danger', title: t('dm.delete'), html: icon('trash', 14), onclick: () => { CC.DEVICES.splice(CC.DEVICES.indexOf(d), 1); CC.saveCustomDevices(); if (CC.emulator.device === d.id) { CC.emulator.device = 'medium'; CC.emulator.applyDevice(); } CC.bus.emit('devices:changed'); CC.emulator.buildToolbar(); } }) : null,
          h('button', { class: 'icon-btn', title: t('run.run'), html: icon('run', 14), onclick: () => { CC.emulator.device = d.id; CC.util.store.set('cc.emu.device', d.id); CC.emulator.buildToolbar(); CC.emulator.applyDevice(); TW.show('running'); CC.actions.run(); } })));
      });
      body.appendChild(h('button', { class: 'btn small dm-create', onclick: () => TW.createDevice() }, icon('plus', 13), ' ', t('dm.create')));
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
