/*
 * designer/attributes.js – panel "Attributes": id, układ (rozmiar, marginesy, ograniczenia),
 * "Common Attributes", zadeklarowane atrybuty oraz wszystkie atrybuty z wyszukiwaniem.
 */
(function () {
  'use strict';
  const CC = window.CC;
  const { h, icon } = CC.util;
  const t = (k, p) => CC.t(k, p);
  const X = () => CC.layoutXml;

  class Attributes {
    constructor(host, editor) {
      this.host = host;
      this.ed = editor;
      this.open = CC.util.store.get('cc.attrs.open', { declared: true, layout: true, common: true, all: false });
      this.tab = CC.util.store.get('cc.attrs.tab', 'basic');
      this.filter = '';
      this.render();
    }

    refreshValues() { this.render(); }

    focusAttr(name) {
      const inp = this.host.querySelector(`[data-attr="${name}"]`);
      if (inp) { inp.focus(); if (inp.select) inp.select(); }
    }

    render() {
      const host = this.host;
      const prevScroll = host.querySelector('.attr-scroll') ? host.querySelector('.attr-scroll').scrollTop : 0;
      const active = document.activeElement && host.contains(document.activeElement) ? document.activeElement.dataset.attr : null;
      host.innerHTML = '';
      host.appendChild(h('div', { class: 'panel-head' }, h('span', { class: 'panel-title' }, t('le.attributes'))));
      const scroll = h('div', { class: 'attr-scroll' });
      host.appendChild(scroll);
      const ed = this.ed;
      const node = ed.selected;
      if (!node) { scroll.appendChild(h('div', { class: 'empty' }, t('le.selectHint'))); return; }
      const short = X().shortTag(node.tag);
      const parent = ed.parentOf(node);
      const kind = parent ? CC.renderer.layoutKind(parent) : null;

      // nagłówek z id
      const idInput = h('input', { class: 'attr-input', value: X().idOf(node) || '', placeholder: 'id', 'data-attr': 'android:id', spellcheck: 'false' });
      idInput.addEventListener('change', () => ed.renameId(node, idInput.value.trim()));
      idInput.addEventListener('keydown', e => { if (e.key === 'Enter') idInput.blur(); });
      scroll.appendChild(h('div', { class: 'attr-header' },
        h('span', { class: 'attr-tag' }, short),
        h('label', { class: 'attr-id' }, h('span', null, 'id'), idInput)));

      // Zakładki grup – zamiast jednej długiej listy (mniej danych naraz)
      const textual = /Text|Button|Chip|CheckBox|Radio|Switch|Toggle|EditText|Spinner/.test(short) || 'android:text' in node.attrs;
      const image = /Image|FloatingActionButton/.test(short);
      const groups = [
        ['basic', t('attr.g.basic')],
        ['layout', t('attr.g.layout')],
        textual ? ['text', t('attr.g.text')] : null,
        ['look', t('attr.g.look')],
        ['behavior', t('attr.g.behavior')],
        ['declared', t('attr.g.declared') + ` (${Object.keys(node.attrs).filter(k => k !== 'android:id').length})`],
        ['all', t('attr.g.all')]
      ].filter(Boolean);
      if (!groups.some(g => g[0] === this.tab)) this.tab = 'basic';
      const tabs = h('div', { class: 'attr-tabs', role: 'tablist' });
      groups.forEach(([id, label]) => {
        const b = h('button', { class: 'attr-tab' + (this.tab === id ? ' on' : ''), role: 'tab', 'aria-selected': String(this.tab === id) }, label);
        b.addEventListener('click', () => { this.tab = id; CC.util.store.set('cc.attrs.tab', id); this.render(); });
        tabs.appendChild(b);
      });
      scroll.appendChild(tabs);
      const body = h('div', { class: 'attr-group' });
      scroll.appendChild(body);
      const rows = list => list.forEach(a => body.appendChild(this.row(node, a)));
      const common = CC.widgets.COMMON[short] || ['android:background', 'android:alpha', 'android:contentDescription'];
      const TEXT = ['android:text', 'android:hint', 'android:textSize', 'android:textColor', 'android:textStyle', 'android:textAlignment', 'android:gravity', 'android:fontFamily', 'android:maxLines', 'android:ellipsize', 'android:inputType', 'android:textAllCaps', 'android:letterSpacing', 'android:lineSpacingExtra'];
      const LOOK = [image ? 'android:src' : null, image ? 'android:scaleType' : null, image ? 'app:tint' : null, 'android:background', 'android:backgroundTint', 'android:alpha', 'android:elevation', 'android:padding', /Button|Card|Chip/.test(short) ? 'app:cornerRadius' : null, /Card/.test(short) ? 'app:cardCornerRadius' : null, /Card/.test(short) ? 'app:cardBackgroundColor' : null, /Button|Chip/.test(short) ? 'app:icon' : null, /Button/.test(short) ? 'app:strokeColor' : null, 'android:rotation'].filter(Boolean);
      const BEHAV = ['android:visibility', 'android:enabled', 'android:clickable', 'android:focusable', /Check|Radio|Switch|Toggle/.test(short) ? 'android:checked' : null, /Spinner|ListView/.test(short) ? 'android:entries' : null, /Progress|Seek/.test(short) ? 'android:max' : null, /Progress|Seek/.test(short) ? 'android:progress' : null, /Progress/.test(short) ? 'android:indeterminate' : null, 'android:contentDescription', 'android:tooltipText', 'android:onClick'].filter(Boolean);
      switch (this.tab) {
        case 'basic': {
          rows(['android:layout_width', 'android:layout_height']);
          rows(common.filter(a => !/layout_(width|height)/.test(a)).slice(0, 7));
          body.appendChild(h('p', { class: 'attr-hint' }, t('attr.hintTabs')));
          break;
        }
        case 'layout':
          rows(['android:layout_width', 'android:layout_height']);
          if (kind === 'constraint') body.appendChild(this.constraintWidget(node, parent));
          if (kind === 'linear-v' || kind === 'linear-h') rows(['android:layout_weight', 'android:layout_gravity']);
          if (kind === 'frame' || kind === 'scroll-v') rows(['android:layout_gravity']);
          if (kind === 'relative') rows(['android:layout_alignParentTop', 'android:layout_alignParentBottom', 'android:layout_alignParentStart', 'android:layout_alignParentEnd', 'android:layout_centerInParent', 'android:layout_below', 'android:layout_toEndOf']);
          if (kind === 'grid') rows(['android:layout_columnSpan', 'android:layout_rowSpan', 'android:layout_columnWeight']);
          if (/LinearLayout/.test(short)) rows(['android:orientation', 'android:gravity']);
          if (node !== ed.root) body.appendChild(this.marginBox(node));
          rows(['android:padding']);
          break;
        case 'text': rows(TEXT); break;
        case 'look': rows(LOOK); break;
        case 'behavior': rows(BEHAV); break;
        case 'declared': {
          Object.keys(node.attrs).filter(k => k !== 'android:id').sort().forEach(k => body.appendChild(this.row(node, k, true)));
          const add = h('input', { class: 'attr-input', placeholder: t('le.addAttr'), list: 'cc-all-attrs' });
          add.addEventListener('change', () => {
            const name = add.value.trim();
            if (!name) return;
            if (node.attrs[name] == null) node.attrs[name] = '';
            this.render();
            this.focusAttr(name);
          });
          body.appendChild(h('div', { class: 'attr-row add' }, h('span', { class: 'attr-name' }, '+'), add));
          break;
        }
        case 'all': {
          const f = h('input', { class: 'search-input', type: 'search', placeholder: t('le.filterAttrs'), value: this.filter });
          const list = h('div');
          const fill = () => {
            list.innerHTML = '';
            const found = CC.widgets.ALL_ATTRS.filter(a => !this.filter || a.toLowerCase().includes(this.filter));
            found.slice(0, 60).forEach(a => list.appendChild(this.row(node, a)));
            if (found.length > 60) list.appendChild(h('p', { class: 'attr-hint' }, t('attr.more', { n: found.length - 60 })));
          };
          f.addEventListener('input', () => { this.filter = f.value.toLowerCase(); fill(); });
          body.append(f, list);
          fill();
          if (this.filter) setTimeout(() => { f.focus(); f.setSelectionRange(f.value.length, f.value.length); }, 0);
          break;
        }
      }

      if (!document.getElementById('cc-all-attrs')) {
        const dl = h('datalist', { id: 'cc-all-attrs' });
        CC.widgets.ALL_ATTRS.forEach(a => dl.appendChild(h('option', { value: a })));
        document.body.appendChild(dl);
      }
      scroll.scrollTop = prevScroll;
      if (active) this.focusAttr(active);
    }

    section(parent, key, title, fill) {
      const sec = h('div', { class: 'attr-sec' + (this.open[key] ? ' open' : '') });
      const head = h('div', { class: 'attr-sec-head' }, h('span', { class: 'caret' }, this.open[key] ? '▾' : '▸'), title);
      head.addEventListener('click', () => { this.open[key] = !this.open[key]; CC.util.store.set('cc.attrs.open', this.open); this.render(); });
      sec.appendChild(head);
      if (this.open[key]) { const body = h('div', { class: 'attr-sec-body' }); fill(body); sec.appendChild(body); }
      parent.appendChild(sec);
    }

    set(node, attr, value) {
      if (value === '' || value == null) delete node.attrs[attr];
      else node.attrs[attr] = value;
      this.ed.commit({ keepAttrs: true });
    }

    /** Wiersz atrybutu z edytorem dopasowanym do typu. */
    row(node, attr, removable) {
      const type = CC.widgets.ATTR_TYPES[attr] || guessType(attr);
      const val = node.attrs[attr] ?? '';
      const name = attr.replace(/^android:/, '').replace(/^app:layout_constraint/, '⊞ ').replace(/^app:/, 'app:');
      const row = h('div', { class: 'attr-row' + (val !== '' ? ' set' : '') }, h('span', { class: 'attr-name', title: attr }, name));
      let input;
      const commit = v => this.set(node, attr, v);
      if (type.type === 'enum' && !type.edit) {
        input = h('select', { class: 'attr-input', 'data-attr': attr });
        const opts = type.options.includes(val) ? type.options : [...type.options, val];
        opts.forEach(o => input.appendChild(h('option', { value: o }, o || '—')));
        input.value = val;
        input.addEventListener('change', () => commit(input.value));
      } else {
        input = h('input', { class: 'attr-input', value: val, 'data-attr': attr, spellcheck: 'false' });
        const listId = 'dl-' + attr.replace(/[^\w]/g, '_');
        const options = this.suggestions(attr, type);
        if (options.length) {
          input.setAttribute('list', listId);
          if (!document.getElementById(listId)) { const dl = h('datalist', { id: listId }); document.body.appendChild(dl); }
          const dl = document.getElementById(listId);
          dl.innerHTML = '';
          options.forEach(o => dl.appendChild(h('option', { value: o })));
        }
        input.addEventListener('change', () => commit(input.value.trim()));
        input.addEventListener('keydown', e => { if (e.key === 'Enter') input.blur(); if (e.key === 'Escape') { input.value = val; input.blur(); } });
      }
      row.appendChild(input);
      if (type.type === 'color') {
        const R = CC.renderer.createContext({});
        const c = CC.renderer.resolveColor(R, val);
        const sw = h('input', { type: 'color', class: 'attr-swatch', value: toHex(c) || '#000000', title: t('le.pickColor') });
        sw.addEventListener('change', () => commit('#FF' + sw.value.slice(1).toUpperCase()));
        row.appendChild(sw);
      }
      if ((type.type === 'string') && val && !val.startsWith('@')) {
        row.appendChild(h('button', { class: 'mini-btn', title: t('le.extract'), onclick: () => this.ed.extractString(node, attr), html: icon('wand', 12) }));
      }
      if (removable) row.appendChild(h('button', { class: 'mini-btn', title: t('le.removeAttr'), onclick: () => commit(''), html: icon('close', 12) }));
      return row;
    }

    suggestions(attr, type) {
      const vals = CC.project.values();
      const out = [];
      if (type.options) out.push(...type.options.filter(Boolean));
      if (type.type === 'string') Object.keys(vals.string).forEach(k => out.push('@string/' + k));
      if (type.type === 'color') { Object.keys(vals.color).forEach(k => out.push('@color/' + k)); out.push('?attr/colorPrimary', '?attr/colorSecondary', '?attr/colorSurface', '@android:color/white', '@android:color/black', '@android:color/transparent'); }
      if (type.type === 'drawable') {
        CC.project.paths().forEach(p => { const m = /\/res\/(drawable|mipmap)[\w-]*\/(\w+)\./.exec(p); if (m) out.push(`@${m[1]}/${m[2]}`); });
        out.push('@android:drawable/ic_menu_add', '@android:drawable/ic_menu_delete', '@android:drawable/ic_menu_edit', '@android:drawable/ic_menu_search', '@android:drawable/ic_menu_send', '@android:drawable/ic_menu_share', '@android:drawable/ic_menu_camera', '@android:drawable/btn_star_big_on', '@android:drawable/ic_dialog_info');
      }
      if (type.type === 'dim') out.push('0dp', '4dp', '8dp', '16dp', '24dp', '32dp');
      if (attr === 'android:entries') Object.keys(vals.array).forEach(k => out.push('@array/' + k));
      if (attr === 'layout') CC.project.layouts().forEach(l => out.push('@layout/' + l));
      if (/layout_(below|above|toEndOf|toStartOf)/.test(attr) && this.ed.root) CC.layoutXml.ids(this.ed.root).forEach(i => out.push('@id/' + i.id));
      return [...new Set(out)];
    }

    marginBox(node) {
      const box = h('div', { class: 'margin-box' }, h('div', { class: 'mb-title' }, t('le.margins')));
      const grid = h('div', { class: 'mb-grid' });
      const field = (attr, cls) => {
        const i = h('input', { class: 'mb-in ' + cls, value: (node.attrs[attr] || '').replace(/dp$/, ''), placeholder: '0', 'data-attr': attr, title: attr });
        i.addEventListener('change', () => { const v = i.value.trim(); this.set(node, attr, v ? (/^\d+(\.\d+)?$/.test(v) ? v + 'dp' : v) : ''); });
        return i;
      };
      grid.append(field('android:layout_marginTop', 't'), field('android:layout_marginStart', 's'), h('div', { class: 'mb-center' }, field('android:layout_margin', 'all')), field('android:layout_marginEnd', 'e'), field('android:layout_marginBottom', 'b'));
      box.appendChild(grid);
      return box;
    }

    /** Widżet ograniczeń (jak w Android Studio) – kwadrat z czterema stronami. */
    constraintWidget(node, parent) {
      const ids = ['parent', ...X().ids(this.ed.root).map(i => i.id).filter(id => id !== X().idOf(node))];
      const wrap = h('div', { class: 'cw' }, h('div', { class: 'mb-title' }, t('le.constraints')));
      const sides = [
        ['top', ['app:layout_constraintTop_toTopOf', 'app:layout_constraintTop_toBottomOf'], ['Top', 'Bottom']],
        ['start', ['app:layout_constraintStart_toStartOf', 'app:layout_constraintStart_toEndOf'], ['Start', 'End']],
        ['end', ['app:layout_constraintEnd_toEndOf', 'app:layout_constraintEnd_toStartOf'], ['End', 'Start']],
        ['bottom', ['app:layout_constraintBottom_toBottomOf', 'app:layout_constraintBottom_toTopOf'], ['Bottom', 'Top']]
      ];
      const grid = h('div', { class: 'cw-grid' });
      sides.forEach(([side, attrs, edges]) => {
        const cur = attrs.find(a => node.attrs[a]);
        const curTarget = cur ? node.attrs[cur].replace(/^@\+?id\//, '') : '';
        const curEdge = cur ? edges[attrs.indexOf(cur)] : edges[0];
        const sel = h('select', { class: 'cw-sel cw-' + side, title: side });
        sel.appendChild(h('option', { value: '' }, '×'));
        ids.forEach(id => edges.forEach((ed, i) => {
          if (id === 'parent' && i === 1) return;
          sel.appendChild(h('option', { value: id + '|' + i }, `${id}.${ed.toLowerCase()}`));
        }));
        sel.value = cur ? `${curTarget}|${id2edge(curTarget, curEdge, edges)}` : '';
        sel.addEventListener('change', () => {
          attrs.forEach(a => delete node.attrs[a]);
          if (side === 'start') { delete node.attrs['app:layout_constraintLeft_toLeftOf']; delete node.attrs['app:layout_constraintLeft_toRightOf']; }
          if (side === 'end') { delete node.attrs['app:layout_constraintRight_toRightOf']; delete node.attrs['app:layout_constraintRight_toLeftOf']; }
          if (sel.value) {
            const [id, i] = sel.value.split('|');
            node.attrs[attrs[+i]] = id === 'parent' ? 'parent' : '@+id/' + id;
          }
          this.ed.commit({ keepAttrs: true });
        });
        grid.appendChild(sel);
      });
      const center = h('div', { class: 'cw-box' }, h('span', null, CC.layoutXml.idOf(node) || CC.layoutXml.shortTag(node.tag)));
      grid.appendChild(center);
      wrap.appendChild(grid);
      const hb = node.attrs['app:layout_constraintHorizontal_bias'] ?? '0.5';
      const vb = node.attrs['app:layout_constraintVertical_bias'] ?? '0.5';
      const bias = (attr, v, label) => {
        const r = h('input', { type: 'range', min: 0, max: 1, step: 0.01, value: v, 'data-attr': attr });
        r.addEventListener('change', () => this.set(node, attr, r.value === '0.5' ? '' : r.value));
        return h('label', { class: 'cw-bias' }, h('span', null, label), r);
      };
      wrap.append(bias('app:layout_constraintHorizontal_bias', hb, t('le.hbias')), bias('app:layout_constraintVertical_bias', vb, t('le.vbias')));
      return wrap;
    }
  }

  function id2edge(target, edge, edges) { return edges.indexOf(edge) < 0 ? 0 : edges.indexOf(edge); }

  function guessType(attr) {
    if (/color|Color|tint|Tint|background/.test(attr)) return { type: 'color' };
    if (/margin|padding|Size|size|Width|Height|elevation|Radius|radius/.test(attr)) return { type: 'dim' };
    if (/src|icon|drawable|Drawable/.test(attr)) return { type: 'drawable' };
    if (/text|Text|hint|title|Title|label|description|Description/.test(attr)) return { type: 'string' };
    return { type: 'text' };
  }

  function toHex(c) {
    if (!c) return null;
    if (/^#[0-9a-f]{6}$/i.test(c)) return c;
    if (/^#[0-9a-f]{3}$/i.test(c)) return '#' + c.slice(1).split('').map(x => x + x).join('');
    const m = /rgba?\((\d+),(\d+),(\d+)/.exec(c.replace(/\s/g, ''));
    if (m) return '#' + [m[1], m[2], m[3]].map(x => (+x).toString(16).padStart(2, '0')).join('');
    return null;
  }

  CC.designer = CC.designer || {};
  CC.designer.Attributes = Attributes;
})();
