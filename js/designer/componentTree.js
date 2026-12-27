/*
 * designer/componentTree.js – drzewo komponentów (Component Tree) z przeciąganiem do zmiany kolejności/rodzica.
 */
(function () {
  'use strict';
  const CC = window.CC;
  const { h, icon } = CC.util;
  const t = (k, p) => CC.t(k, p);
  const X = () => CC.layoutXml;

  class ComponentTree {
    constructor(host, editor) {
      this.host = host;
      this.ed = editor;
      this.collapsed = new Set();
      this.render();
    }

    render() {
      const host = this.host;
      const scroll = host.querySelector('.tree-list') ? host.querySelector('.tree-list').scrollTop : 0;
      host.innerHTML = '';
      host.appendChild(h('div', { class: 'panel-head' }, h('span', { class: 'panel-title' }, t('le.tree'))));
      const list = h('div', { class: 'tree-list' });
      host.appendChild(list);
      const ed = this.ed;
      if (!ed.root) return;
      const problems = CC.lint.forFile(ed.path);
      const text = CC.project.get(ed.path) || '';
      const offs = ed.tagOffsets(text);
      const order = ed.orderedNodes();
      const lineOfNode = n => { const o = offs[order.indexOf(n)]; return o == null ? -1 : text.slice(0, o).split('\n').length; };
      const walk = (node, depth) => {
        const id = X().idOf(node);
        const short = X().shortTag(node.tag);
        const txt = node.attrs['android:text'] || node.attrs['android:hint'] || node.attrs['app:title'] || '';
        const line = lineOfNode(node);
        const issues = problems.filter(p => p.line === line);
        const hasKids = node.children.length > 0;
        const row = h('div', { class: 'tree-row' + (node === ed.selected ? ' sel' : ''), draggable: node === ed.root ? 'false' : 'true', style: { paddingLeft: (6 + depth * 14) + 'px' } },
          h('span', { class: 'tree-toggle' + (hasKids ? '' : ' none') }, hasKids ? (this.collapsed.has(node.uid) ? '▸' : '▾') : ''),
          h('span', { class: 'tree-ic' }, iconFor(short)),
          h('span', { class: 'tree-name' }, id || short),
          txt ? h('span', { class: 'tree-text' }, `"${CC.renderer.resolveText(CC.renderer.createContext({}), txt).slice(0, 24)}"`) : null,
          issues.length ? h('span', { class: 'tree-issue ' + (issues.some(i => i.severity === 'error') ? 'err' : 'warn'), title: issues.map(i => i.message).join('\n') }, '!') : null
        );
        row.querySelector('.tree-toggle').addEventListener('click', e => {
          e.stopPropagation();
          if (this.collapsed.has(node.uid)) this.collapsed.delete(node.uid); else this.collapsed.add(node.uid);
          this.render();
        });
        row._ed = ed; row._node = node; /* dla obsługi z klawiatury (cappy-a11y.js) */
        row.addEventListener('click', () => ed.select(node));
        row.addEventListener('contextmenu', e => ed.contextMenu(e, node));
        row.addEventListener('dblclick', () => { if (node !== ed.root) ed.attrs.focusAttr('android:id'); });
        // przeciąganie w drzewie
        row.addEventListener('dragstart', e => {
          CC.designer.drag = { type: 'node', uid: node.uid };
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', id || short);
        });
        row.addEventListener('dragend', () => { CC.designer.drag = null; this.clearMarks(); });
        row.addEventListener('dragover', e => {
          const d = CC.designer.drag;
          if (!d) return;
          const where = this.dropWhere(e, row, node);
          if (!where) return;
          e.preventDefault();
          this.clearMarks();
          row.classList.add('drop-' + where);
        });
        row.addEventListener('dragleave', () => row.classList.remove('drop-before', 'drop-after', 'drop-inside'));
        row.addEventListener('drop', e => {
          const d = CC.designer.drag;
          if (!d) return;
          e.preventDefault();
          const where = this.dropWhere(e, row, node);
          this.clearMarks();
          CC.designer.drag = null;
          if (where) this.drop(d, node, where);
        });
        list.appendChild(row);
        if (!this.collapsed.has(node.uid)) node.children.forEach(c => walk(c, depth + 1));
      };
      walk(ed.root, 0);
      list.scrollTop = scroll;
      const sel = list.querySelector('.tree-row.sel');
      if (sel) sel.scrollIntoView({ block: 'nearest' });
    }

    clearMarks() { this.host.querySelectorAll('.drop-before, .drop-after, .drop-inside').forEach(r => r.classList.remove('drop-before', 'drop-after', 'drop-inside')); }

    dropWhere(e, row, node) {
      const ed = this.ed;
      const d = CC.designer.drag;
      const dragged = d.type === 'node' ? X().find(ed.root, d.uid) : null;
      if (dragged && (dragged === node || ed.isAncestor(dragged, node))) return null;
      const r = row.getBoundingClientRect();
      const f = (e.clientY - r.top) / r.height;
      const container = ed.canHaveChildren(node);
      if (node === ed.root) return container ? 'inside' : null;
      if (container && f > 0.25 && f < 0.75) return 'inside';
      return f < 0.5 ? 'before' : 'after';
    }

    drop(d, target, where) {
      const ed = this.ed;
      let node;
      if (d.type === 'palette') node = CC.widgets.createNode(CC.widgets.paletteItem(d.id), ed.root);
      else { node = X().find(ed.root, d.uid); if (!node) return; ed.detach(node); }
      let parent, index;
      if (where === 'inside') { parent = target; index = target.children.length; }
      else { parent = ed.parentOf(target); index = parent.children.indexOf(target) + (where === 'after' ? 1 : 0); }
      ed.cleanLayoutAttrs(node, parent);
      if (CC.renderer.layoutKind(parent) === 'constraint' && !Object.keys(node.attrs).some(k => /layout_constraint\w+_to/.test(k))) {
        node.attrs['app:layout_constraintStart_toStartOf'] = 'parent';
        node.attrs['app:layout_constraintTop_toTopOf'] = 'parent';
      }
      ed.insertNode(node, parent, index);
      ed.selected = node;
      ed.commit();
    }
  }

  function iconFor(short) {
    const p = CC.widgets.PALETTE.find(x => CC.layoutXml.shortTag(x.tag) === short);
    return p ? p.icon : (/Layout$/.test(short) ? '⊞' : '□');
  }

  CC.designer = CC.designer || {};
  CC.designer.ComponentTree = ComponentTree;
})();
