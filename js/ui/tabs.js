/*
 * ui/tabs.js – karty otwartych plików: edytor kodu, edytor layoutu (Design/Split/Code), podgląd obrazów.
 */
(function () {
  'use strict';
  const CC = window.CC;
  const { h, icon } = CC.util;
  const t = (k, p) => CC.t(k, p);

  const T = CC.tabs = {
    list: [], // { path, editor, el, tabEl }
    active: null,

    init(bar, host) {
      T.bar = bar;
      T.host = host;
      // kółko myszy przewija karty w poziomie
      bar.addEventListener('wheel', e => {
        if (bar.scrollWidth <= bar.clientWidth) return;
        e.preventDefault();
        bar.scrollLeft += Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      }, { passive: false });
      CC.bus.on('file:changed', e => {
        const tab = T.list.find(x => x.path === e.path);
        if (tab && tab.code && e.source !== 'editor:' + e.path) tab.code.setValue(CC.project.get(e.path) || '', true);
        T.lintSoon();
      });
      CC.bus.on('files:structure', () => {
        T.list.filter(x => !CC.project.exists(x.path)).forEach(x => T.close(x.path));
        T.renderBar();
      });
      CC.bus.on('problems', () => T.list.forEach(x => x.code && !x.layout && x.code.setProblems(CC.lint.forFile(x.path))));
      CC.bus.on('project:loaded', () => { [...T.list].forEach(x => T.close(x.path, true)); T.restore(); });
      CC.bus.on('lang', () => T.renderBar());
    },

    lintSoon: CC.util.debounce(() => CC.lint.run(), 600),

    restore() {
      const saved = CC.util.store.get('cc.tabs', null);
      const paths = (saved && saved.paths || []).filter(p => CC.project.exists(p));
      if (!paths.length) {
        const main = CC.project.findClassFile(CC.project.launcherActivity());
        const layout = CC.project.layoutPath(CC.project.layoutOfActivity(CC.project.launcherActivity()) || 'activity_main');
        if (CC.project.exists(layout)) paths.push(layout);
        if (main) paths.push(main);
      }
      paths.forEach(p => T.open(p, true));
      const act = saved && saved.active && CC.project.exists(saved.active) ? saved.active : paths[0];
      if (act) T.activate(act);
      CC.lint.run();
    },

    persist() { CC.util.store.set('cc.tabs', { paths: T.list.map(x => x.path), active: T.active }); },

    open(path, noActivate) {
      let tab = T.list.find(x => x.path === path);
      if (!tab) {
        const el = h('div', { class: 'tab-page hidden' });
        T.host.appendChild(el);
        tab = { path, el };
        const content = CC.project.get(path) || '';
        if (/\/res\/layout[\w-]*\/[\w]+\.xml$/.test(path)) {
          tab.layout = new CC.designer.LayoutEditor(el, path);
          tab.code = tab.layout.code;
        } else if (typeof content === 'string' && content.startsWith('data:')) {
          el.appendChild(h('div', { class: 'image-view' }, h('img', { src: content, alt: path }), h('div', { class: 'hint' }, path)));
        } else {
          tab.code = new CC.CodeEditor(el, {
            lang: CC.util.langOf(path), path, value: content,
            onChange: v => CC.project.set(path, v, 'editor:' + path),
            onCursor: (line, col) => CC.bus.emit('cursor', { line, col })
          });
          tab.code.setProblems(CC.lint.forFile(path));
        }
        T.list.push(tab);
      }
      if (!noActivate) T.activate(path);
      else T.renderBar();
      T.persist();
      return tab;
    },

    activate(path) {
      T.active = path;
      T.list.forEach(x => x.el.classList.toggle('hidden', x.path !== path));
      T.renderBar();
      const tab = T.list.find(x => x.path === path);
      if (tab) {
        if (tab.layout) { tab.layout.renderCanvas(); tab.layout.focus(); }
        else if (tab.code) { tab.code.render(); tab.code.focus(); }
      }
      CC.bus.emit('tab:active', path);
      T.persist();
    },

    close(path, silent) {
      const i = T.list.findIndex(x => x.path === path);
      if (i < 0) return;
      const tab = T.list[i];
      if (tab.layout) tab.layout.destroy();
      tab.el.remove();
      T.list.splice(i, 1);
      if (T.active === path) {
        const next = T.list[Math.min(i, T.list.length - 1)];
        T.active = null;
        if (next && !silent) T.activate(next.path);
      }
      T.renderBar();
      T.persist();
      if (!T.list.length) CC.bus.emit('tab:active', null);
    },

    current() { return T.list.find(x => x.path === T.active); },

    renderBar() {
      const bar = T.bar;
      if (!bar) return;
      bar.innerHTML = '';
      T.list.forEach(tab => {
        const name = CC.util.basename(tab.path);
        const hasErr = (CC.lint.last || []).some(p => p.path === tab.path && p.severity === 'error');
        const el = h('div', { class: 'tab' + (tab.path === T.active ? ' active' : '') + (hasErr ? ' has-error' : ''), title: tab.path },
          h('span', { class: 'pt-ic', html: CC.projectTree.fileIcon(tab.path) }),
          h('span', { class: 'tab-name' }, name),
          h('button', { class: 'tab-close', html: icon('close', 11), title: t('dialog.close') }));
        el.addEventListener('click', e => { if (e.target.closest('.tab-close')) { T.close(tab.path); return; } T.activate(tab.path); });
        el.addEventListener('auxclick', e => { if (e.button === 1) T.close(tab.path); });
        el.addEventListener('contextmenu', e => {
          e.preventDefault();
          CC.ui.menu(e.clientX, e.clientY, [
            { label: t('tabs.close'), fn: () => T.close(tab.path) },
            { label: t('tabs.closeOthers'), fn: () => T.list.filter(x => x !== tab).map(x => x.path).forEach(p => T.close(p)) },
            { label: t('tabs.closeAll'), fn: () => T.list.map(x => x.path).forEach(p => T.close(p)) }
          ]);
        });
        bar.appendChild(el);
      });
      if (!T.list.length) bar.appendChild(h('div', { class: 'tab-empty' }, t('tabs.empty')));
      const empty = document.getElementById('editorEmpty');
      if (empty) empty.classList.toggle('hidden', T.list.length > 0);
    },

    /** Przejście do miejsca w pliku (np. z panelu Problems/Logcat). */
    goto(path, line, col) {
      const tab = T.open(path);
      if (tab.layout) {
        if (tab.layout.mode === 'design') { tab.layout.mode = 'split'; tab.layout.buildToolbar(); tab.layout.applyMode(); }
        setTimeout(() => tab.code.revealLine(line, col), 60);
      } else if (tab.code) setTimeout(() => tab.code.revealLine(line, col), 30);
    }
  };
})();
