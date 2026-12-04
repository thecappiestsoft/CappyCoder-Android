/*
 * designer/layoutEditor.js – edytor layoutu XML jak w Android Studio:
 * tryby Code / Split / Design, paleta, drzewo komponentów, atrybuty, podgląd (Design/Blueprint),
 * cofanie/ponawianie (Ctrl+Z / Ctrl+Y), schowek, skróty klawiszowe.
 */
(function () {
  'use strict';
  const CC = window.CC;
  const { h, icon } = CC.util;
  const t = (k, p) => CC.t(k, p);
  const X = () => CC.layoutXml;

  class LayoutEditor {
    constructor(host, path) {
      this.path = path;
      this.layoutName = CC.util.basename(path).replace(/\.xml$/, '');
      const prefs = CC.util.store.get('cc.designer', {});
      this.mode = prefs.mode || 'design';         // code | split | design
      this.surface = prefs.surface || 'design';   // design | blueprint | both
      this.device = prefs.device || 'medium';
      this.landscape = false;
      this.night = !!prefs.night;
      this.locale = '';
      this.zoom = null; // null = dopasuj
      this.selected = null;
      this.undoStack = [];
      this.redoStack = [];
      this.root = null;
      this.error = null;

      this.el = h('div', { class: 'le', tabindex: '-1' });
      host.appendChild(this.el);
      this.build();
      this.loadFromFile();
      this.unsub = [
        CC.bus.on('file:changed', e => this.onFileChanged(e)),
        CC.bus.on('lang', () => this.relabel()),
        CC.bus.on('problems', () => this.tree && this.tree.render()),
        CC.bus.on('theme', () => this.renderCanvas())
      ];
    }

    savePrefs() {
      CC.util.store.set('cc.designer', { mode: this.mode, surface: this.surface, device: this.device, night: this.night });
    }

    /* ---------- Budowa interfejsu ---------- */
    build() {
      this.toolbar = h('div', { class: 'le-toolbar' });
      this.left = h('div', { class: 'le-left' });
      this.paletteHost = h('div', { class: 'le-palette' });
      this.treeHost = h('div', { class: 'le-tree' });
      this.left.append(this.paletteHost, h('div', { class: 'le-split-h' }), this.treeHost);
      this.codeHost = h('div', { class: 'le-code' });
      this.canvasHost = h('div', { class: 'le-canvas' });
      this.center = h('div', { class: 'le-center' }, this.codeHost, this.canvasHost);
      this.right = h('div', { class: 'le-right' });
      this.main = h('div', { class: 'le-main' }, this.left, this.center, this.right);
      this.el.append(this.toolbar, this.main);

      this.code = new CC.CodeEditor(this.codeHost, {
        lang: 'xml', path: this.path, value: CC.project.get(this.path) || '',
        onChange: v => { this.fromCode = true; CC.project.set(this.path, v, 'editor:' + this.path); this.fromCode = false; },
        onCursor: (line) => { CC.bus.emit('cursor', { line }); if (this.mode === 'split') this.selectFromCodeLine(line); }
      });
      this.palette = new CC.designer.Palette(this.paletteHost, this);
      this.tree = new CC.designer.ComponentTree(this.treeHost, this);
      this.attrs = new CC.designer.Attributes(this.right, this);
      this.canvas = new CC.designer.Canvas(this.canvasHost, this);
      if (CC.wings) CC.wings.designer(this);
      this.buildToolbar();
      this.applyMode();
      // skróty projektanta działają, gdy ta karta jest aktywna (także po użyciu menu)
      this.keyHandler = e => {
        if (CC.tabs.active !== this.path || this.mode === 'code') return;
        if (document.querySelector('.modal-scrim')) return;
        if (e.target.closest && e.target.closest('input, textarea, select, .ce, .emu-panel')) return;
        this.onKey(e);
      };
      document.addEventListener('keydown', this.keyHandler);
      this.makeResizable();
    }

    makeResizable() {
      const handle = this.left.querySelector('.le-split-h');
      handle.addEventListener('pointerdown', e => {
        e.preventDefault();
        const startY = e.clientY, startH = this.paletteHost.offsetHeight;
        const move = ev => { this.paletteHost.style.flex = `0 0 ${Math.max(80, startH + ev.clientY - startY)}px`; };
        const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', up);
      });
    }

    buildToolbar() {
      const tb = this.toolbar;
      tb.innerHTML = '';
      const seg = (items, value, onPick, cls) => {
        const s = h('div', { class: 'seg ' + (cls || '') });
        items.forEach(([v, ic, label]) => {
          const b = h('button', { class: 'seg-btn' + (v === value ? ' on' : ''), title: label, html: icon(ic, 14) + (cls === 'labels' ? `<span>${label}</span>` : '') });
          b.addEventListener('click', () => { onPick(v); s.querySelectorAll('.seg-btn').forEach(x => x.classList.toggle('on', x === b)); });
          s.appendChild(b);
        });
        return s;
      };
      const devSel = h('select', { class: 'cc-select', title: t('le.device') });
      CC.DEVICES.forEach(d => devSel.appendChild(h('option', { value: d.id }, d.name)));
      devSel.value = this.device;
      devSel.onchange = () => { this.device = devSel.value; this.zoom = null; this.savePrefs(); this.renderCanvas(); };
      const locSel = h('select', { class: 'cc-select', title: t('le.locale') }, h('option', { value: '' }, t('le.defaultLocale')));
      CC.project.locales().forEach(l => locSel.appendChild(h('option', { value: l }, l)));
      locSel.value = this.locale;
      locSel.onchange = () => { this.locale = locSel.value; this.renderCanvas(); };
      this.zoomLabel = h('span', { class: 'zoom-label' }, '');
      const btn = (ic, title, fn, on) => h('button', { class: 'icon-btn' + (on ? ' active' : ''), title, html: icon(ic, 15), onclick: fn });
      tb.append(
        seg([['design', 'eye', t('le.design')], ['blueprint', 'blueprint', t('le.blueprint')], ['both', 'layers', t('le.both')]], this.surface, v => { this.surface = v; this.savePrefs(); this.renderCanvas(); }),
        h('span', { class: 'tb-sep' }),
        devSel,
        btn('rotate', t('le.orientation'), () => { this.landscape = !this.landscape; this.zoom = null; this.renderCanvas(); }),
        btn('eye', t('le.night'), e => { this.night = !this.night; e.currentTarget.classList.toggle('active', this.night); this.savePrefs(); this.renderCanvas(); }, this.night),
        locSel,
        h('span', { class: 'tb-sep' }),
        btn('zoomOut', t('le.zoomOut'), () => this.setZoom((this.currentZoom || 1) / 1.2)),
        this.zoomLabel,
        btn('zoomIn', t('le.zoomIn'), () => this.setZoom((this.currentZoom || 1) * 1.2)),
        btn('fit', t('le.zoomFit'), () => this.setZoom(null)),
        h('span', { class: 'tb-flex' }),
        seg([['code', 'code', t('le.code')], ['split', 'split', t('le.split')], ['design', 'design', t('le.designMode')]], this.mode, v => { this.mode = v; this.savePrefs(); this.applyMode(); }, 'labels')
      );
    }

    relabel() { this.buildToolbar(); this.palette.render(); this.tree.render(); this.attrs.render(); this.renderCanvas(); }

    applyMode() {
      this.el.dataset.mode = this.mode;
      this.codeHost.classList.toggle('hidden', this.mode === 'design');
      this.canvasHost.classList.toggle('hidden', this.mode === 'code');
      this.left.classList.toggle('hidden', this.mode !== 'design');
      this.right.classList.toggle('hidden', this.mode !== 'design');
      if (this.mode !== 'design') this.code.setValue(CC.project.get(this.path) || '', true);
      requestAnimationFrame(() => this.renderCanvas());
    }

    setZoom(z) { this.zoom = z ? CC.util.clamp(z, 0.2, 3) : null; this.canvas.applyZoom(); }

    /* ---------- Model ---------- */
    loadFromFile() {
      const text = CC.project.get(this.path) || '';
      const res = X().parse(text);
      if (res.error) { this.error = res.error; this.root = null; }
      else { this.error = null; this.root = res.root; }
      this.renderAll();
    }

    onFileChanged(e) {
      if (e.path === this.path) {
        if (e.source === 'designer:' + this.path) return;
        const prevPath = this.selected ? this.nodePath(this.selected) : null;
        if (!(e.source || '').startsWith('editor:' + this.path)) this.code.setValue(CC.project.get(this.path) || '', true);
        const res = X().parse(CC.project.get(this.path) || '');
        if (res.error) { this.error = res.error; }
        else { this.error = null; this.root = res.root; this.selected = prevPath ? this.nodeAtPath(prevPath) : null; }
        this.renderAll(true);
      } else if (/\/res\/(values|drawable|mipmap|layout)/.test(e.path) || /themes\.xml$/.test(e.path)) {
        this.renderCanvas();
      }
    }

    nodePath(node) {
      const path = [];
      let cur = node;
      while (cur && cur !== this.root) {
        const p = X().parentOf(this.root, cur.uid);
        if (!p) break;
        path.unshift(p.children.indexOf(cur));
        cur = p;
      }
      return path;
    }

    nodeAtPath(path) {
      let cur = this.root;
      for (const i of path) { if (!cur || !cur.children[i]) return cur; cur = cur.children[i]; }
      return cur;
    }

    /** Zapis zmian z edytora wizualnego do pliku XML (z historią cofania). */
    commit(opts) {
      if (!this.root) return;
      const before = CC.project.get(this.path);
      const after = X().serialize(this.root);
      if (before === after) { this.renderAll(); return; }
      this.undoStack.push(before);
      if (this.undoStack.length > 100) this.undoStack.shift();
      this.redoStack = [];
      CC.project.set(this.path, after, 'designer:' + this.path);
      if (this.mode !== 'design') this.code.setValue(after, true);
      this.renderAll(opts && opts.keepAttrs);
    }

    undo() {
      if (!this.undoStack.length) return;
      this.redoStack.push(CC.project.get(this.path));
      const prev = this.undoStack.pop();
      this.restore(prev);
    }

    redo() {
      if (!this.redoStack.length) return;
      this.undoStack.push(CC.project.get(this.path));
      this.restore(this.redoStack.pop());
    }

    restore(text) {
      const sel = this.selected ? this.nodePath(this.selected) : null;
      CC.project.set(this.path, text, 'designer:' + this.path);
      const res = X().parse(text);
      this.root = res.root || this.root;
      this.selected = sel ? this.nodeAtPath(sel) : null;
      this.code.setValue(text, true);
      this.renderAll();
    }

    /* ---------- Rysowanie ---------- */
    renderAll(keepAttrs) {
      this.tree.render();
      if (!keepAttrs) this.attrs.render();
      else this.attrs.refreshValues();
      this.renderCanvas();
    }

    renderCanvas() { if (this.canvas) this.canvas.render(); }

    select(node, opts) {
      this.selected = node;
      this.tree.render();
      this.attrs.render();
      this.canvas.updateSelection();
      if (node && this.mode === 'split' && !(opts && opts.fromCode)) this.revealInCode(node);
      if (opts && opts.focus !== false) this.el.focus({ preventScroll: true });
    }

    /** Pozycje znaczników w tekście (w kolejności przejścia drzewa). */
    tagOffsets(text) {
      const clean = text.replace(/<!--[\s\S]*?-->/g, m => ' '.repeat(m.length)).replace(/<\?[\s\S]*?\?>/g, m => ' '.repeat(m.length));
      const out = [];
      const re = /<([A-Za-z][\w.:-]*)/g;
      let m;
      while ((m = re.exec(clean))) out.push(m.index);
      return out;
    }

    orderedNodes() {
      const list = [];
      if (this.root) X().walk(this.root, n => { list.push(n); });
      return list;
    }

    revealInCode(node) {
      const text = CC.project.get(this.path) || '';
      const idx = this.orderedNodes().indexOf(node);
      const off = this.tagOffsets(text)[idx];
      if (off == null) return;
      const line = text.slice(0, off).split('\n').length;
      const col = off - text.lastIndexOf('\n', off - 1);
      this.code.revealLine(line, col);
      this.el.focus({ preventScroll: true });
    }

    selectFromCodeLine(line) {
      const text = CC.project.get(this.path) || '';
      const offs = this.tagOffsets(text);
      const lineStart = text.split('\n').slice(0, line).join('\n').length;
      let idx = -1;
      offs.forEach((o, i) => { if (o <= lineStart) idx = i; });
      const node = this.orderedNodes()[idx];
      if (node && node !== this.selected) { this.selected = node; this.canvas.updateSelection(); }
    }

    /* ---------- Operacje na węzłach ---------- */
    parentOf(node) { return this.root ? X().parentOf(this.root, node.uid) : null; }

    insertNode(node, parent, index) {
      index = index == null || index < 0 ? parent.children.length : Math.min(index, parent.children.length);
      parent.children.splice(index, 0, node);
    }

    detach(node) {
      const p = this.parentOf(node);
      if (!p) return -1;
      const i = p.children.indexOf(node);
      p.children.splice(i, 1);
      return i;
    }

    isAncestor(a, b) {
      let found = false;
      X().walk(a, n => { if (n === b) { found = true; return false; } });
      return found;
    }

    canHaveChildren(node) {
      if (!node) return false;
      const short = X().shortTag(node.tag);
      if (short === 'include' || short === 'merge') return false;
      if (/^(ScrollView|NestedScrollView|HorizontalScrollView|MaterialCardView|CardView)$/.test(short) && node.children.length >= 1 && /ScrollView/.test(short)) return false;
      return CC.views.isContainer(node.tag) && !/^(Spinner|ListView|GridView|RecyclerView|WebView|ViewPager2|BottomNavigationView|SearchView)$/.test(short);
    }

    /** Usuwa atrybuty specyficzne dla poprzedniego układu rodzica. */
    cleanLayoutAttrs(node, newParent) {
      const kind = newParent ? CC.renderer.layoutKind(newParent) : null;
      for (const k of Object.keys(node.attrs)) {
        if (kind !== 'constraint' && /^app:layout_constraint/.test(k)) delete node.attrs[k];
        if (kind !== 'relative' && /^android:layout_(alignParent|center|below|above|toEndOf|toStartOf|toLeftOf|toRightOf|align(Top|Bottom|Start|End|Left|Right|Baseline))/.test(k)) delete node.attrs[k];
        if (!/^linear/.test(kind || '') && k === 'android:layout_weight') delete node.attrs[k];
        if (kind !== 'grid' && /^android:layout_(column|row)/.test(k)) delete node.attrs[k];
      }
      if (kind === 'linear-h' && node.attrs['android:layout_width'] === '0dp' && !node.attrs['android:layout_weight']) node.attrs['android:layout_width'] = 'wrap_content';
      if (kind !== 'constraint' && (node.attrs['android:layout_width'] === '0dp' && !node.attrs['android:layout_weight'])) node.attrs['android:layout_width'] = 'match_parent';
    }

    deleteSelected() {
      const n = this.selected;
      if (!n || n === this.root) return;
      const p = this.parentOf(n);
      const i = this.detach(n);
      // usuń odwołania w ograniczeniach
      const id = X().idOf(n);
      if (id) X().walk(this.root, m => { for (const [k, v] of Object.entries(m.attrs)) if (/^app:layout_constraint\w+_to\w+Of$/.test(k) && v.replace(/^@\+?id\//, '') === id) delete m.attrs[k]; });
      this.selected = p && p.children[Math.min(i, p.children.length - 1)] || p;
      this.commit();
    }

    duplicateSelected() {
      const n = this.selected;
      if (!n || n === this.root) return;
      const copy = this.cloneWithNewIds(n);
      const p = this.parentOf(n);
      if (CC.renderer.layoutKind(p) === 'constraint') {
        const m = parseFloat(copy.attrs['android:layout_marginTop'] || '0') || 0;
        copy.attrs['android:layout_marginTop'] = (m + 16) + 'dp';
        const s = parseFloat(copy.attrs['android:layout_marginStart'] || '0') || 0;
        copy.attrs['android:layout_marginStart'] = (s + 16) + 'dp';
      }
      this.insertNode(copy, p, p.children.indexOf(n) + 1);
      this.selected = copy;
      this.commit();
    }

    cloneWithNewIds(node) {
      const copy = X().clone(node);
      X().walk(copy, m => {
        const id = X().idOf(m);
        if (id) {
          const base = id.replace(/\d+$/, '');
          const tmp = { uid: 'x', tag: 'x', attrs: {}, children: [this.root, copy] };
          // tymczasowo usuń własne id kopii aby nie kolidowało
          delete m.attrs['android:id'];
          m.attrs = Object.assign({ 'android:id': '@+id/' + X().uniqueId(tmp, base) }, m.attrs);
        }
      });
      return copy;
    }

    copySelected() {
      if (!this.selected || this.selected === this.root) return;
      LayoutEditor.clipboard = X().clone(this.selected);
      CC.bus.emit('status', t('status.copied'));
    }

    paste() {
      const clip = LayoutEditor.clipboard;
      if (!clip || !this.root) return;
      let target = this.selected && this.canHaveChildren(this.selected) ? this.selected : (this.selected ? this.parentOf(this.selected) : this.root);
      if (!target) target = this.root;
      const node = this.cloneWithNewIds(clip);
      this.cleanLayoutAttrs(node, target);
      if (CC.renderer.layoutKind(target) === 'constraint') {
        node.attrs['app:layout_constraintStart_toStartOf'] = node.attrs['app:layout_constraintStart_toStartOf'] || 'parent';
        node.attrs['app:layout_constraintTop_toTopOf'] = node.attrs['app:layout_constraintTop_toTopOf'] || 'parent';
      }
      this.insertNode(node, target);
      this.selected = node;
      this.commit();
    }

    wrapSelected(tag, extra) {
      const n = this.selected;
      if (!n || n === this.root) return;
      const p = this.parentOf(n);
      const i = p.children.indexOf(n);
      const wrapper = { uid: CC.util.uid(), tag, attrs: { 'android:id': '@+id/' + X().uniqueId(this.root, X().shortTag(tag).replace(/^Material/, '')), 'android:layout_width': n.attrs['android:layout_width'] || 'wrap_content', 'android:layout_height': n.attrs['android:layout_height'] || 'wrap_content' }, children: [] };
      Object.assign(wrapper.attrs, extra || {});
      // przenieś atrybuty pozycjonowania na kontener
      for (const k of Object.keys(n.attrs)) if (/^app:layout_constraint|^android:layout_margin|^android:layout_weight|^android:layout_gravity/.test(k)) { wrapper.attrs[k] = n.attrs[k]; delete n.attrs[k]; }
      p.children.splice(i, 1, wrapper);
      this.cleanLayoutAttrs(n, wrapper);
      if (CC.renderer.layoutKind(wrapper) === 'constraint') { n.attrs['app:layout_constraintStart_toStartOf'] = 'parent'; n.attrs['app:layout_constraintTop_toTopOf'] = 'parent'; }
      wrapper.children.push(n);
      this.selected = wrapper;
      this.commit();
    }

    move(delta) {
      const n = this.selected;
      if (!n || n === this.root) return;
      const p = this.parentOf(n);
      const i = p.children.indexOf(n);
      const j = CC.util.clamp(i + delta, 0, p.children.length - 1);
      if (i === j) return;
      p.children.splice(i, 1);
      p.children.splice(j, 0, n);
      this.commit();
    }

    nudge(dx, dy) {
      const n = this.selected;
      if (!n || n === this.root) return;
      const p = this.parentOf(n);
      if (CC.renderer.layoutKind(p) !== 'constraint') return;
      const bump = (attr, d) => {
        const v = parseFloat(n.attrs[attr] || '0') || 0;
        const nv = Math.max(0, v + d);
        if (nv) n.attrs[attr] = nv + 'dp'; else delete n.attrs[attr];
      };
      if (dx) {
        if (n.attrs['app:layout_constraintStart_toStartOf'] || n.attrs['app:layout_constraintStart_toEndOf']) bump('android:layout_marginStart', dx);
        else if (n.attrs['app:layout_constraintEnd_toEndOf'] || n.attrs['app:layout_constraintEnd_toStartOf']) bump('android:layout_marginEnd', -dx);
      }
      if (dy) {
        if (n.attrs['app:layout_constraintTop_toTopOf'] || n.attrs['app:layout_constraintTop_toBottomOf']) bump('android:layout_marginTop', dy);
        else if (n.attrs['app:layout_constraintBottom_toBottomOf'] || n.attrs['app:layout_constraintBottom_toTopOf']) bump('android:layout_marginBottom', -dy);
      }
      this.commit({ keepAttrs: true });
    }

    clearConstraints(node) {
      node = node || this.selected;
      if (!node) return;
      for (const k of Object.keys(node.attrs)) if (/^app:layout_constraint/.test(k)) delete node.attrs[k];
      this.commit();
    }

    center(axis) {
      const n = this.selected;
      if (!n || n === this.root) return;
      const p = this.parentOf(n);
      const kind = CC.renderer.layoutKind(p);
      if (kind === 'constraint') {
        if (axis !== 'v') { n.attrs['app:layout_constraintStart_toStartOf'] = 'parent'; n.attrs['app:layout_constraintEnd_toEndOf'] = 'parent'; delete n.attrs['app:layout_constraintStart_toEndOf']; delete n.attrs['app:layout_constraintEnd_toStartOf']; delete n.attrs['android:layout_marginStart']; delete n.attrs['android:layout_marginEnd']; delete n.attrs['app:layout_constraintHorizontal_bias']; }
        if (axis !== 'h') { n.attrs['app:layout_constraintTop_toTopOf'] = 'parent'; n.attrs['app:layout_constraintBottom_toBottomOf'] = 'parent'; delete n.attrs['app:layout_constraintTop_toBottomOf']; delete n.attrs['app:layout_constraintBottom_toTopOf']; delete n.attrs['android:layout_marginTop']; delete n.attrs['android:layout_marginBottom']; delete n.attrs['app:layout_constraintVertical_bias']; }
      } else if (kind === 'relative') {
        n.attrs[axis === 'h' ? 'android:layout_centerHorizontal' : axis === 'v' ? 'android:layout_centerVertical' : 'android:layout_centerInParent'] = 'true';
      } else {
        n.attrs['android:layout_gravity'] = axis === 'h' ? 'center_horizontal' : axis === 'v' ? 'center_vertical' : 'center';
      }
      this.commit();
    }

    /** Zmiana id z aktualizacją odwołań w layoucie i w kodzie Kotlin. */
    renameId(node, newId) {
      newId = newId.replace(/^@\+?id\//, '').replace(/[^\w]/g, '_');
      const old = X().idOf(node);
      if (!newId || newId === old) return;
      if (X().findById(this.root, newId)) { CC.ui.toast(t('le.idExists', { id: newId })); return; }
      node.attrs = Object.assign({ 'android:id': '@+id/' + newId }, node.attrs, { 'android:id': '@+id/' + newId });
      if (old) {
        X().walk(this.root, m => { for (const [k, v] of Object.entries(m.attrs)) if (k !== 'android:id' && /^@\+?id\//.test(v) && v.replace(/^@\+?id\//, '') === old) m.attrs[k] = v.replace(old, newId); });
        const camel = s => s.replace(/_([a-z0-9])/g, (mm, c) => c.toUpperCase());
        CC.project.kotlinFiles().forEach(p => {
          const src = CC.project.get(p);
          const out = src.replace(new RegExp(`\\bR\\.id\\.${old}\\b`, 'g'), 'R.id.' + newId).replace(new RegExp(`\\bbinding\\.${camel(old)}\\b`, 'g'), 'binding.' + camel(newId));
          if (out !== src) CC.project.set(p, out, 'refactor');
        });
      }
      this.commit();
    }

    /** "Extract string resource" – zamiana tekstu na @string/... */
    extractString(node, attr) {
      const v = node.attrs[attr];
      if (!v || v.startsWith('@')) return;
      let name = (X().idOf(node) || 'text') + '_' + attr.split(':').pop();
      name = name.replace(/[^\w]/g, '_').toLowerCase();
      const vals = CC.project.values().string;
      let n = name, i = 2;
      while (n in vals && vals[n] !== v) n = name + '_' + i++;
      CC.project.putString(n, v);
      node.attrs[attr] = '@string/' + n;
      this.commit();
      CC.bus.emit('status', t('status.extracted', { name: n }));
    }

    onKey(e) {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && (e.key === 'z' || e.key === 'Z') && !e.shiftKey) { e.preventDefault(); this.undo(); return; }
      if (mod && (e.key === 'y' || ((e.key === 'z' || e.key === 'Z') && e.shiftKey))) { e.preventDefault(); this.redo(); return; }
      if (mod && e.key === 'c') { e.preventDefault(); this.copySelected(); return; }
      if (mod && e.key === 'x') { e.preventDefault(); this.copySelected(); this.deleteSelected(); return; }
      if (mod && e.key === 'v') { e.preventDefault(); this.paste(); return; }
      if (mod && e.key === 'd') { e.preventDefault(); this.duplicateSelected(); return; }
      if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); this.deleteSelected(); return; }
      if (e.key === 'Escape') { this.select(this.selected ? this.parentOf(this.selected) : null); return; }
      const step = e.shiftKey ? 8 : 1;
      if (e.key === 'ArrowLeft') { e.preventDefault(); this.nudge(-step, 0); }
      if (e.key === 'ArrowRight') { e.preventDefault(); this.nudge(step, 0); }
      if (e.key === 'ArrowUp') { e.preventDefault(); if (e.altKey) this.move(-1); else this.nudge(0, -step); }
      if (e.key === 'ArrowDown') { e.preventDefault(); if (e.altKey) this.move(1); else this.nudge(0, step); }
    }

    /** Menu kontekstowe (prawy przycisk na podglądzie lub w drzewie). */
    contextMenu(ev, node) {
      ev.preventDefault();
      if (node) this.select(node);
      const isRoot = node === this.root;
      const parentKind = node && !isRoot ? CC.renderer.layoutKind(this.parentOf(node)) : null;
      const items = [
        { label: t('ctx.cut'), key: 'Ctrl+X', disabled: isRoot, fn: () => { this.copySelected(); this.deleteSelected(); } },
        { label: t('ctx.copy'), key: 'Ctrl+C', disabled: isRoot, fn: () => this.copySelected() },
        { label: t('ctx.paste'), key: 'Ctrl+V', disabled: !LayoutEditor.clipboard, fn: () => this.paste() },
        { label: t('ctx.duplicate'), key: 'Ctrl+D', disabled: isRoot, fn: () => this.duplicateSelected() },
        { label: t('ctx.delete'), key: 'Del', disabled: isRoot, fn: () => this.deleteSelected() },
        '-',
        { label: t('ctx.moveUp'), key: 'Alt+↑', disabled: isRoot, fn: () => this.move(-1) },
        { label: t('ctx.moveDown'), key: 'Alt+↓', disabled: isRoot, fn: () => this.move(1) },
        '-',
        { label: t('ctx.centerH'), disabled: isRoot, fn: () => this.center('h') },
        { label: t('ctx.centerV'), disabled: isRoot, fn: () => this.center('v') },
        { label: t('ctx.center'), disabled: isRoot, fn: () => this.center('both') },
        parentKind === 'constraint' ? { label: t('ctx.clearConstraints'), fn: () => this.clearConstraints() } : null,
        '-',
        { label: t('ctx.wrapLinear'), disabled: isRoot, fn: () => this.wrapSelected('LinearLayout', { 'android:orientation': 'vertical' }) },
        { label: t('ctx.wrapConstraint'), disabled: isRoot, fn: () => this.wrapSelected('androidx.constraintlayout.widget.ConstraintLayout') },
        { label: t('ctx.wrapFrame'), disabled: isRoot, fn: () => this.wrapSelected('FrameLayout') },
        { label: t('ctx.wrapCard'), disabled: isRoot, fn: () => this.wrapSelected('com.google.android.material.card.MaterialCardView') },
        '-',
        { label: t('ctx.gotoXml'), fn: () => { this.mode = 'split'; this.buildToolbar(); this.applyMode(); setTimeout(() => this.revealInCode(node), 50); } },
        { label: t('ctx.gotoCode'), disabled: !X().idOf(node || { attrs: {} }), fn: () => CC.app.gotoUsage(X().idOf(node)) }
      ].filter(Boolean);
      CC.ui.menu(ev.clientX, ev.clientY, items);
    }

    destroy() {
      document.removeEventListener('keydown', this.keyHandler);
      this.unsub.forEach(u => u());
      this.canvas.destroy();
      this.el.remove();
    }

    focus() { if (this.mode === 'code') this.code.focus(); else this.el.focus({ preventScroll: true }); }
  }

  CC.designer = CC.designer || {};
  CC.designer.LayoutEditor = LayoutEditor;
})();
