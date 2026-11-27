/*
 * ui/projectTree.js – okno narzędziowe "Project" z widokami "Android" i "Project" (jak w Android Studio),
 * menu kontekstowe: nowa aktywność, klasa Kotlin, layout, zasób values, drawable, import obrazka, zmiana nazwy, usuwanie.
 */
(function () {
  'use strict';
  const CC = window.CC;
  const { h, icon } = CC.util;
  const t = (k, p) => CC.t(k, p);
  const MAIN = 'app/src/main';

  const PT = CC.projectTree = {
    view: CC.util.store.get('cc.tree.view', 'android'),
    collapsed: new Set(CC.util.store.get('cc.tree.collapsed', [])),

    init(host) {
      PT.host = host;
      CC.bus.on('files:structure', PT.render);
      CC.bus.on('project:loaded', PT.render);
      CC.bus.on('lang', PT.render);
      CC.bus.on('tab:active', p => { PT.active = p; PT.markActive(); });
      CC.bus.on('problems', PT.render);
      PT.render();
    },

    fileIcon(path) {
      const e = CC.util.ext(path);
      if (e === 'kt') return '<span class="fi fi-kt">K</span>';
      if (e === 'kts' || /gradle/.test(path)) return '<span class="fi fi-gr">G</span>';
      if (/AndroidManifest/.test(path)) return '<span class="fi fi-mf">M</span>';
      if (/\/layout\//.test(path)) return '<span class="fi fi-ly">L</span>';
      if (/\/values/.test(path)) return '<span class="fi fi-va">V</span>';
      if (/\/(drawable|mipmap)/.test(path)) return '<span class="fi fi-dr">D</span>';
      if (e === 'toml' || e === 'properties' || e === 'pro') return '<span class="fi fi-pr">P</span>';
      return '<span class="fi">F</span>';
    },

    /** Struktura widoku "Android". */
    androidModel() {
      const P = CC.project;
      const paths = P.paths();
      const node = (label, children, extra) => Object.assign({ label, children }, extra || {});
      const leaf = (path, label) => ({ label: label || CC.util.basename(path), path });
      const javaRoot = `${MAIN}/java/`;
      const pkgs = {};
      paths.filter(p => p.startsWith(javaRoot) && /\.(kt|java)$/.test(p)).forEach(p => {
        const pkg = CC.util.dirname(p.slice(javaRoot.length)).replace(/\//g, '.');
        (pkgs[pkg] = pkgs[pkg] || []).push(leaf(p, CC.util.basename(p).replace(/\.kt$/, '')));
      });
      const resDirs = {};
      paths.filter(p => p.startsWith(`${MAIN}/res/`)).forEach(p => {
        const rel = p.slice(`${MAIN}/res/`.length);
        const dir = rel.split('/')[0];
        const base = dir.replace(/-.*$/, '');
        const qual = dir.includes('-') ? dir.slice(dir.indexOf('-') + 1) : '';
        (resDirs[base] = resDirs[base] || []).push(leaf(p, CC.util.basename(p) + (qual ? ` (${qual})` : '')));
      });
      Object.values(resDirs).forEach(l => l.sort((a, b) => a.label.localeCompare(b.label)));
      const gradle = [
        ['build.gradle.kts', 'build.gradle.kts (Project)'], ['app/build.gradle.kts', 'build.gradle.kts (Module :app)'],
        ['app/proguard-rules.pro', 'proguard-rules.pro'], ['gradle.properties', 'gradle.properties'],
        ['gradle/wrapper/gradle-wrapper.properties', 'gradle-wrapper.properties'], ['gradle/libs.versions.toml', 'libs.versions.toml (Version Catalog)'],
        ['settings.gradle.kts', 'settings.gradle.kts (Project Settings)']
      ].filter(([p]) => P.exists(p)).map(([p, l]) => leaf(p, l));
      const other = paths.filter(p => !p.startsWith(MAIN + '/') && !gradle.some(g => g.path === p)).map(p => leaf(p, p));
      return [
        node('app', [
          node('manifests', [leaf(`${MAIN}/AndroidManifest.xml`)], { id: 'manifests', dir: MAIN }),
          node('kotlin+java', Object.keys(pkgs).sort().map(k => node(k, pkgs[k], { id: 'pkg:' + k, dir: javaRoot + k.replace(/\./g, '/'), pkgIcon: true })), { id: 'java', dir: javaRoot + CC.templates.pkgPath(P.data.pkg) }),
          node('res', Object.keys(resDirs).sort().map(k => node(k, resDirs[k], { id: 'res:' + k, dir: `${MAIN}/res/${k}`, resType: k })), { id: 'res', dir: `${MAIN}/res` })
        ], { id: 'app', module: true }),
        node('Gradle Scripts', gradle.concat(other), { id: 'gradle', gradle: true })
      ];
    },

    /** Struktura widoku "Project" (rzeczywiste katalogi). */
    projectModel() {
      const root = { label: CC.project.data.name, children: [], id: '/', dir: '' };
      const dirs = { '': root };
      CC.project.paths().forEach(p => {
        const parts = p.split('/');
        let cur = '';
        for (let i = 0; i < parts.length - 1; i++) {
          const next = cur ? cur + '/' + parts[i] : parts[i];
          if (!dirs[next]) { dirs[next] = { label: parts[i], children: [], id: '/' + next, dir: next }; dirs[cur].children.push(dirs[next]); }
          cur = next;
        }
        dirs[cur].children.push({ label: parts[parts.length - 1], path: p });
      });
      const sort = n => { if (!n.children) return; n.children.sort((a, b) => (!!b.children - !!a.children) || a.label.localeCompare(b.label)); n.children.forEach(sort); };
      sort(root);
      return [root];
    },

    render() {
      const host = PT.host;
      if (!host) return;
      const scroll = host.querySelector('.ptree') ? host.querySelector('.ptree').scrollTop : 0;
      host.innerHTML = '';
      const sel = h('select', { class: 'cc-select tiny' }, h('option', { value: 'android' }, 'Android'), h('option', { value: 'project' }, 'Project'));
      sel.value = PT.view;
      sel.onchange = () => { PT.view = sel.value; CC.util.store.set('cc.tree.view', PT.view); PT.render(); };
      host.appendChild(h('div', { class: 'panel-head' }, sel, h('span', { class: 'tb-flex' }),
        h('button', { class: 'icon-btn', title: t('tree.new'), html: icon('plus', 14), onclick: e => PT.newMenu(e.clientX, e.clientY, null) })));
      const list = h('div', { class: 'ptree' });
      host.appendChild(list);
      const errs = new Set((CC.lint.last || []).filter(p => p.severity === 'error').map(p => p.path));
      const model = PT.view === 'android' ? PT.androidModel() : PT.projectModel();
      const walk = (n, depth) => {
        if (n.children) {
          const open = !PT.collapsed.has(n.id);
          const row = h('div', { class: 'pt-row dir', style: { paddingLeft: 4 + depth * 14 + 'px' } },
            h('span', { class: 'pt-caret' }, open ? '▾' : '▸'),
            h('span', { class: 'pt-ic', html: n.module ? '<span class="fi fi-mod">▣</span>' : n.pkgIcon ? '<span class="fi fi-pkg">▤</span>' : icon('folder', 14) }),
            h('span', { class: 'pt-label' + (n.module ? ' bold' : '') }, n.label));
          row.addEventListener('click', () => { if (open) PT.collapsed.add(n.id); else PT.collapsed.delete(n.id); CC.util.store.set('cc.tree.collapsed', [...PT.collapsed]); PT.render(); });
          row.addEventListener('contextmenu', e => { e.preventDefault(); PT.newMenu(e.clientX, e.clientY, n); });
          list.appendChild(row);
          if (open) n.children.forEach(c => walk(c, depth + 1));
        } else {
          const row = h('div', { class: 'pt-row file' + (n.path === PT.active ? ' active' : '') + (errs.has(n.path) ? ' has-error' : ''), style: { paddingLeft: 18 + depth * 14 + 'px' }, title: n.path },
            h('span', { class: 'pt-ic', html: PT.fileIcon(n.path) }),
            h('span', { class: 'pt-label' }, n.label));
          row.dataset.path = n.path;
          row.addEventListener('click', () => CC.tabs.open(n.path));
          row.addEventListener('contextmenu', e => { e.preventDefault(); PT.fileMenu(e.clientX, e.clientY, n.path); });
          list.appendChild(row);
        }
      };
      model.forEach(n => walk(n, 0));
      list.scrollTop = scroll;
    },

    markActive() {
      if (!PT.host) return;
      PT.host.querySelectorAll('.pt-row.file').forEach(r => r.classList.toggle('active', r.dataset.path === PT.active));
    },

    newMenu(x, y, n) {
      CC.ui.menu(x, y, [
        { label: t('new.activity'), fn: () => CC.actions.newActivity() },
        { label: t('new.kotlin'), fn: () => CC.actions.newKotlinFile(n && n.dir && n.dir.includes('/java/') ? n.dir : null) },
        { label: t('new.layout'), fn: () => CC.actions.newLayout() },
        { label: t('new.values'), fn: () => CC.actions.newValues() },
        { label: t('new.drawable'), fn: () => CC.actions.newDrawable() },
        { label: t('new.menu'), fn: () => CC.actions.newMenuRes() },
        { label: t('new.image'), fn: () => CC.actions.importImage() },
        { label: t('new.localization'), fn: () => CC.actions.newLocale() }
      ]);
    },

    fileMenu(x, y, path) {
      const protectedFile = /AndroidManifest\.xml$|settings\.gradle\.kts$|app\/build\.gradle\.kts$/.test(path);
      CC.ui.menu(x, y, [
        { label: t('ctx.open'), fn: () => CC.tabs.open(path) },
        { label: t('ctx.rename'), disabled: protectedFile, fn: () => CC.actions.renameFile(path) },
        { label: t('ctx.delete'), disabled: protectedFile, fn: () => CC.actions.deleteFile(path) },
        '-',
        { label: t('ctx.download'), fn: () => CC.exporter.exportFile(path) },
        { label: t('ctx.copyPath'), fn: () => { navigator.clipboard && navigator.clipboard.writeText(path); CC.bus.emit('status', t('status.copied')); } },
        '-',
        ...PT.newItems()
      ]);
    },

    newItems() {
      return [
        { label: t('new.activity'), fn: () => CC.actions.newActivity() },
        { label: t('new.layout'), fn: () => CC.actions.newLayout() }
      ];
    }
  };
})();
