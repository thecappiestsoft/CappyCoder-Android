/*
 * designer/palette.js – Paleta kontrolek (kategorie + lista, wyszukiwanie).
 * Przeciągnij kontrolkę na podgląd lub do drzewa; dwuklik dodaje ją do zaznaczonego kontenera.
 */
(function () {
  'use strict';
  const CC = window.CC;
  const { h, icon } = CC.util;
  const t = (k, p) => CC.t(k, p);

  const GROUP_COLORS = { common: '#3DDC84', text: '#4FC3F7', buttons: '#BA68C8', widgets: '#FFB74D', layouts: '#64B5F6', containers: '#F06292', helpers: '#90A4AE' };

  class Palette {
    constructor(host, editor) {
      this.host = host;
      this.ed = editor;
      this.group = CC.util.store.get('cc.palette.group', 'common');
      this.query = '';
      this.render();
    }

    render() {
      const host = this.host;
      host.innerHTML = '';
      const head = h('div', { class: 'panel-head' }, h('span', { class: 'panel-title' }, t('le.palette')));
      const search = h('input', { class: 'search-input', type: 'search', placeholder: t('le.searchPalette'), value: this.query });
      search.addEventListener('input', () => { this.query = search.value.trim().toLowerCase(); this.renderList(); });
      head.appendChild(search);
      this.groupsEl = h('div', { class: 'pal-groups' });
      this.listEl = h('div', { class: 'pal-list' });
      host.append(head, h('div', { class: 'pal-body' }, this.groupsEl, this.listEl));
      CC.widgets.GROUPS.forEach(g => {
        const b = h('div', { class: 'pal-group' + (g === this.group ? ' on' : '') }, t('pal.' + g));
        b.addEventListener('click', () => { this.group = g; CC.util.store.set('cc.palette.group', g); this.query = ''; search.value = ''; this.render(); });
        this.groupsEl.appendChild(b);
      });
      this.renderList();
    }

    renderList() {
      const list = this.listEl;
      list.innerHTML = '';
      const items = CC.widgets.PALETTE.filter(p => this.query
        ? (p.name || p.id).toLowerCase().includes(this.query) || CC.layoutXml.shortTag(p.tag).toLowerCase().includes(this.query)
        : p.group === this.group);
      const seen = new Set();
      items.forEach(p => {
        const label = p.name || p.id.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^(\w+) (\w)$/, '$1$2');
        const key = label + p.tag + JSON.stringify(p.attrs);
        if (this.query && seen.has(key)) return;
        seen.add(key);
        const row = h('div', { class: 'pal-item', draggable: 'true', title: p.tag },
          h('span', { class: 'pal-ic', style: { '--c': GROUP_COLORS[p.group] } }, p.icon),
          h('span', { class: 'pal-name' }, displayName(p)));
        row.addEventListener('dragstart', e => {
          CC.designer.drag = { type: 'palette', id: p.id, offX: 0, offY: 0, w: estimate(p).w, h: estimate(p).h };
          e.dataTransfer.effectAllowed = 'copy';
          e.dataTransfer.setData('text/plain', p.tag);
          const ghost = h('div', { class: 'drag-ghost' }, displayName(p));
          document.body.appendChild(ghost);
          e.dataTransfer.setDragImage(ghost, 10, 10);
          setTimeout(() => ghost.remove(), 0);
        });
        row.addEventListener('dragend', () => { CC.designer.drag = null; this.ed.canvas.clearDrop(); });
        row.addEventListener('dblclick', () => this.addToSelection(p));
        list.appendChild(row);
      });
      if (!list.children.length) list.appendChild(h('div', { class: 'empty' }, t('le.noResults')));
    }

    /** Dwuklik: dodaj do zaznaczonego kontenera (lub korzenia). */
    addToSelection(p) {
      const ed = this.ed;
      if (!ed.root) return;
      let target = ed.selected && ed.canHaveChildren(ed.selected) ? ed.selected : (ed.selected ? ed.parentOf(ed.selected) : ed.root);
      if (!target || !ed.canHaveChildren(target)) target = ed.root;
      const node = CC.widgets.createNode(p, ed.root);
      const kind = CC.renderer.layoutKind(target);
      if (kind === 'constraint') {
        node.attrs['app:layout_constraintStart_toStartOf'] = 'parent';
        node.attrs['app:layout_constraintEnd_toEndOf'] = 'parent';
        node.attrs['app:layout_constraintTop_toTopOf'] = 'parent';
        node.attrs['android:layout_marginTop'] = (16 + target.children.length * 56) + 'dp';
        if (node.attrs['android:layout_width'] === 'match_parent') node.attrs['android:layout_width'] = '0dp';
      }
      ed.insertNode(node, target);
      ed.selected = node;
      ed.commit();
    }
  }

  function displayName(p) {
    if (p.name) return p.name;
    const map = { PlainText: 'Plain Text', PasswordNumeric: 'Password (Numeric)', PostalAddress: 'Postal Address', MultilineText: 'Multiline Text', NumberDecimal: 'Number (Decimal)', TextViewT: 'TextView', ButtonB: 'Button', SwitchB: 'Switch', ImageViewW: 'ImageView', RecyclerViewC: 'RecyclerView', ScrollViewC: 'ScrollView', OutlinedButton: 'Button (Outlined)', TextButton: 'Button (Text)', TonalButton: 'Button (Tonal)' };
    return map[p.id] || p.id;
  }

  function estimate(p) {
    const d = v => (/^\d+dp$/.test(v) ? parseInt(v, 10) : v === 'match_parent' ? 300 : null);
    return { w: d(p.size.w) || 110, h: d(p.size.h) || 48 };
  }

  CC.designer = CC.designer || {};
  CC.designer.Palette = Palette;
  CC.designer.displayName = displayName;
})();
