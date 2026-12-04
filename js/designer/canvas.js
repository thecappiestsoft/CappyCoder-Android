/*
 * designer/canvas.js – powierzchnia projektowa: podgląd Design/Blueprint, zaznaczanie, przeciąganie (drag & drop)
 * z palety i między kontenerami, zmiana rozmiaru uchwytami, kotwice ograniczeń ConstraintLayout.
 */
(function () {
  'use strict';
  const CC = window.CC;
  const { h, icon } = CC.util;
  const t = (k, p) => CC.t(k, p);
  const X = () => CC.layoutXml;

  const SIDES = {
    start: { axis: 'h', attrs: ['app:layout_constraintStart_toStartOf', 'app:layout_constraintStart_toEndOf', 'app:layout_constraintLeft_toLeftOf', 'app:layout_constraintLeft_toRightOf'], margin: 'android:layout_marginStart' },
    end: { axis: 'h', attrs: ['app:layout_constraintEnd_toEndOf', 'app:layout_constraintEnd_toStartOf', 'app:layout_constraintRight_toRightOf', 'app:layout_constraintRight_toLeftOf'], margin: 'android:layout_marginEnd' },
    top: { axis: 'v', attrs: ['app:layout_constraintTop_toTopOf', 'app:layout_constraintTop_toBottomOf'], margin: 'android:layout_marginTop' },
    bottom: { axis: 'v', attrs: ['app:layout_constraintBottom_toBottomOf', 'app:layout_constraintBottom_toTopOf'], margin: 'android:layout_marginBottom' }
  };

  class Canvas {
    constructor(host, editor) {
      this.ed = editor;
      this.host = host;
      this.scroll = h('div', { class: 'dc-scroll' });
      this.stage = h('div', { class: 'dc-stage' });
      this.scroll.appendChild(this.stage);
      this.msg = h('div', { class: 'dc-msg hidden' });
      host.append(this.scroll, this.msg);
      this.screens = [];
      this.ro = new ResizeObserver(() => { if (this.ed.zoom == null) this.applyZoom(); });
      this.ro.observe(host);
      this.bindDnd();
      this.scroll.addEventListener('pointerdown', e => {
        if (e.target === this.scroll || e.target === this.stage) this.ed.select(null);
      });
    }

    destroy() { this.ro.disconnect(); }

    /* ---------- Rysowanie ---------- */
    render() {
      const ed = this.ed;
      if (this.host.classList.contains('hidden')) return;
      if (ed.error || !ed.root) {
        this.msg.classList.remove('hidden');
        this.msg.innerHTML = `<b>${t('le.parseError')}</b><br><code>${CC.util.esc(ed.error || '')}</code>`;
        this.stage.innerHTML = '';
        this.screens = [];
        return;
      }
      this.msg.classList.add('hidden');
      const keepScroll = [this.scroll.scrollLeft, this.scroll.scrollTop];
      this.stage.innerHTML = '';
      this.screens = [];
      this.uidMap = new Map();
      X().walk(ed.root, n => { this.uidMap.set(n.uid, n); });
      const kinds = ed.surface === 'both' ? ['design', 'blueprint'] : [ed.surface];
      const dev = CC.deviceById(ed.device);
      const W = ed.landscape ? dev.h : dev.w, H = ed.landscape ? dev.w : dev.h;
      this.size = { w: W, h: H };
      const activity = CC.project.activityOfLayout(ed.layoutName);
      const ctxR = CC.renderer.createContext({ night: ed.night, locale: ed.locale });
      const appTitle = ctxR.values.string.app_name || CC.project.data.name;
      for (const kind of kinds) {
        const wrap = h('div', { class: 'dc-wrap' });
        const label = h('div', { class: 'dc-label' }, `${kind === 'design' ? t('le.design') : t('le.blueprint')} · ${dev.name}`);
        const screen = h('div', { class: 'dc-screen ' + kind + (ed.night ? ' night' : '') });
        screen.style.width = W + 'px';
        screen.style.height = H + 'px';
        const status = h('div', { class: 'dc-status' }, h('span', null, '12:00'), h('span', { class: 'dc-status-ic' }, '▾ ▴ ▮'));
        const showBar = activity && !ctxR.theme.noActionBar && !/Toolbar/.test(CC.project.get(ed.path) || '');
        const appbar = showBar ? h('div', { class: 'dc-appbar' }, appTitle) : null;
        const content = h('div', { class: 'dc-content' });
        const overlay = h('div', { class: 'dc-overlay' });
        screen.append(status);
        if (appbar) screen.append(appbar);
        screen.append(content, h('div', { class: 'dc-nav' }, h('span')), overlay);
        wrap.append(label, h('div', { class: 'dc-holder' }, screen));
        this.stage.appendChild(wrap);
        for (const [k, v] of Object.entries(ctxR.colors)) screen.style.setProperty('--md-' + k, v);
        const R = CC.renderer.render(ed.root, content, { night: ed.night, locale: ed.locale });
        const s = { kind, wrap, screen, content, overlay, R };
        this.screens.push(s);
        this.prepareElements(s);
        screen.addEventListener('pointerdown', e => this.onPointerDown(e, s));
        screen.addEventListener('pointermove', e => this.onHover(e, s));
        screen.addEventListener('pointerleave', () => this.clearHover());
        screen.addEventListener('contextmenu', e => {
          const n = this.nodeAt(e.clientX, e.clientY, s);
          ed.contextMenu(e, n || ed.root);
        });
        screen.addEventListener('dblclick', e => {
          const n = this.nodeAt(e.clientX, e.clientY, s);
          if (n && n.attrs['android:text'] != null) this.ed.attrs.focusAttr('android:text');
        });
      }
      this.applyZoom();
      this.scroll.scrollLeft = keepScroll[0];
      this.scroll.scrollTop = keepScroll[1];
    }

    prepareElements(s) {
      s.content.querySelectorAll('.v').forEach(el => {
        const node = this.uidMap.get(el.dataset.uid);
        if (!node) return;
        if (node !== this.ed.root) {
          el.setAttribute('draggable', 'true');
          el.addEventListener('dragstart', e => this.onDragStart(e, node, el, s));
          el.addEventListener('dragend', () => this.endDrag());
        }
      });
    }

    applyZoom() {
      if (!this.screens.length || !this.size) { this.updateSelection(); return; }
      const ed = this.ed;
      let z = ed.zoom;
      const n = this.screens.length;
      if (z == null) {
        const aw = this.host.clientWidth - 48 - (n - 1) * 32;
        const ah = this.host.clientHeight - 64;
        z = Math.max(0.15, Math.min(1, aw / n / this.size.w, ah / this.size.h));
      }
      ed.currentZoom = z;
      if (ed.zoomLabel) ed.zoomLabel.textContent = Math.round(z * 100) + '%';
      this.screens.forEach(s => {
        s.screen.style.transform = `scale(${z})`;
        s.screen.parentElement.style.width = this.size.w * z + 'px';
        s.screen.parentElement.style.height = this.size.h * z + 'px';
        s.screen.style.setProperty('--z', z);
      });
      this.updateSelection();
    }

    /* ---------- Pomocnicze ---------- */
    nodeOfEl(el) {
      while (el) {
        if (el.classList && el.classList.contains('v') && this.uidMap.has(el.dataset.uid)) return { node: this.uidMap.get(el.dataset.uid), el };
        el = el.parentElement;
      }
      return null;
    }

    nodeAt(x, y, s) {
      const hit = document.elementFromPoint(x, y);
      if (!hit || !s.content.contains(hit)) return null;
      const r = this.nodeOfEl(hit);
      return r ? r.node : null;
    }

    elFor(node, s) { return s.content.querySelector(`[data-uid="${node.uid}"]`); }

    /** Prostokąt elementu w jednostkach dp względem ekranu. */
    rectIn(el, s) {
      const z = this.ed.currentZoom || 1;
      const sr = s.screen.getBoundingClientRect();
      const r = el.getBoundingClientRect();
      return { x: (r.left - sr.left) / z, y: (r.top - sr.top) / z, w: r.width / z, h: r.height / z };
    }

    /* ---------- Zaznaczenie / najechanie ---------- */
    onHover(e, s) {
      if (this.dragging || this.resizing) return;
      const n = this.nodeAt(e.clientX, e.clientY, s);
      this.clearHover();
      if (!n || n === this.ed.selected) return;
      const el = this.elFor(n, s);
      if (!el) return;
      const r = this.rectIn(el, s);
      const box = h('div', { class: 'dc-hover' });
      Object.assign(box.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' });
      s.overlay.appendChild(box);
    }

    clearHover() { this.screens.forEach(s => s.overlay.querySelectorAll('.dc-hover').forEach(x => x.remove())); }

    onPointerDown(e, s) {
      if (e.button !== 0) return;
      if (e.target.closest('.dc-handle, .dc-anchor')) return;
      const n = this.nodeAt(e.clientX, e.clientY, s);
      if (n !== this.ed.selected) this.ed.select(n || this.ed.root);
    }

    updateSelection() {
      this.screens.forEach(s => {
        s.overlay.querySelectorAll('.dc-sel, .dc-handle, .dc-anchor, .dc-lines, .dc-tag').forEach(x => x.remove());
        s.content.querySelectorAll('.v.selected').forEach(x => x.classList.remove('selected'));
        const n = this.ed.selected;
        if (!n) return;
        const el = this.elFor(n, s);
        if (!el) return;
        el.classList.add('selected');
        const r = this.rectIn(el, s);
        const box = h('div', { class: 'dc-sel' });
        Object.assign(box.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' });
        s.overlay.appendChild(box);
        const tag = h('div', { class: 'dc-tag' }, X().idOf(n) || X().shortTag(n.tag));
        Object.assign(tag.style, { left: r.x + 'px', top: Math.max(0, r.y - 18 / (this.ed.currentZoom || 1)) + 'px' });
        s.overlay.appendChild(tag);
        if (n === this.ed.root) return;
        // uchwyty zmiany rozmiaru (w ConstraintLayout w rogach – środki krawędzi zajmują kotwice)
        const parentNode = this.ed.parentOf(n);
        const inCL = parentNode && CC.renderer.layoutKind(parentNode) === 'constraint';
        const handles = inCL
          ? [['e', r.x + r.w, r.y], ['s', r.x, r.y + r.h], ['se', r.x + r.w, r.y + r.h]]
          : [['e', r.x + r.w, r.y + r.h / 2], ['s', r.x + r.w / 2, r.y + r.h], ['se', r.x + r.w, r.y + r.h]];
        handles.forEach(([dir, x, y]) => {
          const hd = h('div', { class: 'dc-handle h-' + dir, title: t('le.resize') });
          Object.assign(hd.style, { left: x + 'px', top: y + 'px' });
          hd.addEventListener('pointerdown', ev => this.startResize(ev, dir, n, el, s));
          s.overlay.appendChild(hd);
        });
        const parent = this.ed.parentOf(n);
        if (parent && CC.renderer.layoutKind(parent) === 'constraint') this.drawConstraints(n, el, r, parent, s);
      });
    }

    /* ---------- Ograniczenia (ConstraintLayout) ---------- */
    sideTarget(n, side) {
      for (const a of SIDES[side].attrs) if (n.attrs[a]) return { attr: a, value: n.attrs[a] };
      return null;
    }

    drawConstraints(n, el, r, parent, s) {
      const svgNS = 'http://www.w3.org/2000/svg';
      const svg = document.createElementNS(svgNS, 'svg');
      svg.setAttribute('class', 'dc-lines');
      svg.setAttribute('width', this.size.w);
      svg.setAttribute('height', this.size.h);
      const parentEl = this.elFor(parent, s);
      const pr = parentEl ? this.rectIn(parentEl.ccSlot || parentEl, s) : { x: 0, y: 0, w: this.size.w, h: this.size.h };
      const line = (x1, y1, x2, y2) => {
        const l = document.createElementNS(svgNS, 'line');
        l.setAttribute('x1', x1); l.setAttribute('y1', y1); l.setAttribute('x2', x2); l.setAttribute('y2', y2);
        svg.appendChild(l);
      };
      const cy = r.y + r.h / 2, cx = r.x + r.w / 2;
      for (const side of Object.keys(SIDES)) {
        const tg = this.sideTarget(n, side);
        if (!tg) continue;
        const toEnd = /_to(End|Right|Bottom)Of$/.test(tg.attr);
        let tr;
        if (tg.value === 'parent') tr = pr;
        else { const sib = X().findById(this.ed.root, tg.value.replace(/^@\+?id\//, '')); const se = sib && this.elFor(sib, s); tr = se ? this.rectIn(se, s) : null; }
        if (!tr) continue;
        if (side === 'start') line(r.x, cy, toEnd ? tr.x + tr.w : tr.x, cy);
        if (side === 'end') line(r.x + r.w, cy, toEnd ? tr.x + tr.w : tr.x, cy);
        if (side === 'top') line(cx, r.y, cx, toEnd ? tr.y + tr.h : tr.y);
        if (side === 'bottom') line(cx, r.y + r.h, cx, toEnd ? tr.y + tr.h : tr.y);
      }
      s.overlay.appendChild(svg);
      // kotwice
      const pos = { start: [r.x, cy], end: [r.x + r.w, cy], top: [cx, r.y], bottom: [cx, r.y + r.h] };
      for (const [side, [x, y]] of Object.entries(pos)) {
        const a = h('div', { class: 'dc-anchor' + (this.sideTarget(n, side) ? ' on' : ''), title: t('le.anchor') });
        Object.assign(a.style, { left: x + 'px', top: y + 'px' });
        a.addEventListener('pointerdown', ev => this.startAnchor(ev, side, n, el, s, x, y));
        s.overlay.appendChild(a);
      }
    }

    startAnchor(ev, side, node, el, s, ax, ay) {
      ev.preventDefault();
      ev.stopPropagation();
      const z = this.ed.currentZoom || 1;
      const sr = s.screen.getBoundingClientRect();
      const svgNS = 'http://www.w3.org/2000/svg';
      const svg = document.createElementNS(svgNS, 'svg');
      svg.setAttribute('class', 'dc-lines dc-rubber');
      svg.setAttribute('width', this.size.w);
      svg.setAttribute('height', this.size.h);
      const l = document.createElementNS(svgNS, 'line');
      l.setAttribute('x1', ax); l.setAttribute('y1', ay); l.setAttribute('x2', ax); l.setAttribute('y2', ay);
      svg.appendChild(l);
      s.overlay.appendChild(svg);
      let moved = false;
      const move = e => {
        moved = true;
        l.setAttribute('x2', (e.clientX - sr.left) / z);
        l.setAttribute('y2', (e.clientY - sr.top) / z);
      };
      const up = e => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        svg.remove();
        if (!moved) { this.removeConstraint(node, side); return; }
        this.connect(node, el, side, e.clientX, e.clientY, s);
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
    }

    removeConstraint(node, side) {
      SIDES[side].attrs.forEach(a => delete node.attrs[a]);
      delete node.attrs[SIDES[side].margin];
      this.ed.commit({ keepAttrs: false });
    }

    connect(node, el, side, cx, cy, s) {
      const parent = this.ed.parentOf(node);
      const parentEl = this.elFor(parent, s);
      const hit = document.elementFromPoint(cx, cy);
      let target = null, tel = null;
      const found = hit && this.nodeOfEl(hit);
      if (found && found.node !== node && found.node !== parent && this.ed.parentOf(found.node) === parent) { target = found.node; tel = found.el; }
      const z = this.ed.currentZoom || 1;
      const sr = s.screen.getBoundingClientRect();
      const px = (cx - sr.left) / z, py = (cy - sr.top) / z;
      const tr = tel ? this.rectIn(tel, s) : this.rectIn(parentEl.ccSlot || parentEl, s);
      const r = this.rectIn(el, s);
      const axis = SIDES[side].axis;
      // krawędź docelowa najbliższa wskaźnikowi
      let edge;
      if (axis === 'h') edge = Math.abs(px - tr.x) < Math.abs(px - (tr.x + tr.w)) ? 's' : 'e';
      else edge = Math.abs(py - tr.y) < Math.abs(py - (tr.y + tr.h)) ? 's' : 'e';
      if (!tel) { edge = side === 'start' || side === 'top' ? 's' : 'e'; }
      const names = {
        start: { s: 'app:layout_constraintStart_toStartOf', e: 'app:layout_constraintStart_toEndOf' },
        end: { s: 'app:layout_constraintEnd_toStartOf', e: 'app:layout_constraintEnd_toEndOf' },
        top: { s: 'app:layout_constraintTop_toTopOf', e: 'app:layout_constraintTop_toBottomOf' },
        bottom: { s: 'app:layout_constraintBottom_toTopOf', e: 'app:layout_constraintBottom_toBottomOf' }
      };
      SIDES[side].attrs.forEach(a => delete node.attrs[a]);
      node.attrs[names[side][edge]] = target ? '@+id/' + X().idOf(target) : 'parent';
      if (target && !X().idOf(target)) {
        const id = X().uniqueId(this.ed.root, X().shortTag(target.tag));
        target.attrs['android:id'] = '@+id/' + id;
        node.attrs[names[side][edge]] = '@+id/' + id;
      }
      // margines = obecna odległość (widok zostaje na miejscu)
      const tEdge = axis === 'h' ? (edge === 's' ? tr.x : tr.x + tr.w) : (edge === 's' ? tr.y : tr.y + tr.h);
      const mine = { start: r.x, end: r.x + r.w, top: r.y, bottom: r.y + r.h }[side];
      const gap = Math.round(side === 'start' || side === 'top' ? mine - tEdge : tEdge - mine);
      if (gap > 0) node.attrs[SIDES[side].margin] = gap + 'dp'; else delete node.attrs[SIDES[side].margin];
      this.ed.commit();
    }

    /* ---------- Zmiana rozmiaru ---------- */
    startResize(ev, dir, node, el, s) {
      ev.preventDefault();
      ev.stopPropagation();
      const z = this.ed.currentZoom || 1;
      const start = { x: ev.clientX, y: ev.clientY, w: el.offsetWidth, h: el.offsetHeight };
      this.resizing = true;
      const tip = h('div', { class: 'dc-tip' });
      s.overlay.appendChild(tip);
      let nw = start.w, nh = start.h;
      const move = e => {
        if (dir.includes('e')) { nw = Math.max(8, Math.round(start.w + (e.clientX - start.x) / z)); el.style.width = nw + 'px'; }
        if (dir.includes('s')) { nh = Math.max(8, Math.round(start.h + (e.clientY - start.y) / z)); el.style.height = nh + 'px'; }
        tip.textContent = `${dir.includes('e') ? nw + 'dp' : '—'} × ${dir.includes('s') ? nh + 'dp' : '—'}`;
        const r = this.rectIn(el, s);
        Object.assign(tip.style, { left: r.x + r.w + 6 + 'px', top: r.y + r.h + 6 + 'px' });
      };
      const up = () => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        this.resizing = false;
        tip.remove();
        if (dir.includes('e')) node.attrs['android:layout_width'] = nw + 'dp';
        if (dir.includes('s')) node.attrs['android:layout_height'] = nh + 'dp';
        this.ed.commit({ keepAttrs: false });
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
    }

    /* ---------- Przeciąganie (drag & drop) ---------- */
    onDragStart(e, node, el, s) {
      e.stopPropagation();
      const z = this.ed.currentZoom || 1;
      const r = el.getBoundingClientRect();
      CC.designer.drag = { type: 'node', uid: node.uid, offX: (e.clientX - r.left) / z, offY: (e.clientY - r.top) / z, w: r.width / z, h: r.height / z };
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', X().idOf(node) || node.tag);
      // mały „duch” zamiast pełnego obrazu widoku (który zasłaniał miejsce upuszczenia)
      const ghost = CC.util.h('div', { class: 'drag-ghost' }, X().idOf(node) || X().shortTag(node.tag));
      document.body.appendChild(ghost);
      try { e.dataTransfer.setDragImage(ghost, 10, 10); } catch (err) { /* */ }
      setTimeout(() => ghost.remove(), 0);
      this.ed.select(node, { focus: false });
    }

    endDrag() {
      CC.designer.drag = null;
      this.dragging = false;
      this.clearDrop();
    }

    bindDnd() {
      this.host.addEventListener('dragover', e => {
        const d = CC.designer.drag;
        if (!d || !this.ed.root) return;
        const s = this.screens.find(x => x.screen.contains(e.target)) || null;
        if (!s) { this.clearDrop(); return; }
        const drop = this.computeDrop(e, s, d);
        if (!drop) { this.clearDrop(); e.dataTransfer.dropEffect = 'none'; return; }
        e.preventDefault();
        e.dataTransfer.dropEffect = d.type === 'palette' ? 'copy' : 'move';
        this.dragging = true;
        this.showDrop(drop, s);
      });
      this.host.addEventListener('dragleave', e => { if (!this.host.contains(e.relatedTarget)) this.clearDrop(); });
      this.host.addEventListener('drop', e => {
        const d = CC.designer.drag;
        if (!d) return;
        e.preventDefault();
        const s = this.screens.find(x => x.screen.contains(e.target));
        const drop = s && this.computeDrop(e, s, d);
        this.clearDrop();
        CC.designer.drag = null;
        this.dragging = false;
        if (drop) this.performDrop(drop, d);
      });
    }

    /** Wylicza miejsce upuszczenia: kontener, indeks, współrzędne. */
    computeDrop(e, s, d) {
      const ed = this.ed;
      const dragged = d.type === 'node' ? this.uidMap.get(d.uid) : null;
      const hit = document.elementFromPoint(e.clientX, e.clientY);
      let found = hit && s.content.contains(hit) ? this.nodeOfEl(hit) : { node: ed.root, el: this.elFor(ed.root, s) };
      if (!found) found = { node: ed.root, el: this.elFor(ed.root, s) };
      // nie można upuścić do siebie ani do potomka
      while (dragged && found && ed.isAncestor(dragged, found.node)) {
        const pEl = found.el.parentElement && found.el.parentElement.closest('.v');
        found = pEl ? this.nodeOfEl(pEl) : null;
      }
      if (!found) return null;
      let container, cEl, refEl = null;
      if (ed.canHaveChildren(found.node) || (found.node === ed.root && CC.views.isContainer(found.node.tag))) { container = found.node; cEl = found.el; }
      else {
        container = ed.parentOf(found.node);
        if (!container) return null;
        cEl = this.elFor(container, s);
        refEl = found.el;
      }
      if (!cEl) return null;
      if (/ScrollView/.test(container.tag) && container.children.length && !(dragged && container.children.includes(dragged))) {
        // ScrollView może mieć tylko jedno dziecko – upuść do jego kontenera
        const only = container.children[0];
        if (ed.canHaveChildren(only)) { container = only; cEl = this.elFor(only, s); refEl = null; } else return null;
      }
      const kind = CC.renderer.layoutKind(container);
      const slot = cEl.ccSlot || cEl;
      const z = ed.currentZoom || 1;
      const sr = slot.getBoundingClientRect();
      const cs = getComputedStyle(slot);
      const lx = (e.clientX - sr.left) / z - (parseFloat(cs.paddingLeft) || 0);
      const ly = (e.clientY - sr.top) / z - (parseFloat(cs.paddingTop) || 0);
      const drop = { container, cEl, kind, index: container.children.length };
      if (kind === 'constraint' || kind === 'relative') {
        drop.x = Math.max(0, Math.round(lx - (d.offX || 0)));
        drop.y = Math.max(0, Math.round(ly - (d.offY || 0)));
        drop.ghost = { w: d.w || 100, h: d.h || 40 };
        if (dragged && ed.parentOf(dragged) === container) drop.index = container.children.indexOf(dragged);
        return drop;
      }
      if (kind === 'frame' || kind === 'scroll-v' || kind === 'scroll-h') {
        const W = slot.clientWidth / 1, H = slot.clientHeight / 1;
        const fx = lx / (W || 1), fy = ly / (H || 1);
        const hz = fx < 0.33 ? 'start' : fx > 0.66 ? 'end' : 'center_horizontal';
        const vt = fy < 0.33 ? 'top' : fy > 0.66 ? 'bottom' : 'center_vertical';
        drop.gravity = kind === 'frame' ? (hz === 'center_horizontal' && vt === 'center_vertical' ? 'center' : `${vt}|${hz}`) : null;
        return drop;
      }
      // układy sekwencyjne
      const kids = [...slot.children].filter(c => c.classList.contains('v') && this.uidMap.has(c.dataset.uid) && (!dragged || c.dataset.uid !== dragged.uid));
      const horizontal = kind === 'linear-h' || kind === 'tabs';
      const flow = kind === 'wrap' || kind === 'grid';
      let idx = kids.length;
      for (let i = 0; i < kids.length; i++) {
        const r = kids[i].getBoundingClientRect();
        const before = horizontal ? e.clientX < r.left + r.width / 2
          : flow ? (e.clientY < r.top || (e.clientY < r.bottom && e.clientX < r.left + r.width / 2))
            : e.clientY < r.top + r.height / 2;
        if (before) { idx = i; break; }
      }
      const refNode = kids[idx] ? this.uidMap.get(kids[idx].dataset.uid) : null;
      drop.index = refNode ? container.children.indexOf(refNode) : container.children.length;
      drop.line = { horizontal, ref: kids[idx] || null, last: kids[kids.length - 1] || null };
      return drop;
    }

    showDrop(drop, s) {
      this.clearDrop();
      const box = this.rectIn(drop.cEl.ccSlot || drop.cEl, s);
      const outline = h('div', { class: 'dc-drop-target' });
      Object.assign(outline.style, { left: box.x + 'px', top: box.y + 'px', width: box.w + 'px', height: box.h + 'px' });
      s.overlay.appendChild(outline);
      const cs = getComputedStyle(drop.cEl.ccSlot || drop.cEl);
      if (drop.ghost) {
        const g = h('div', { class: 'dc-ghost' });
        Object.assign(g.style, { left: box.x + (parseFloat(cs.paddingLeft) || 0) + drop.x + 'px', top: box.y + (parseFloat(cs.paddingTop) || 0) + drop.y + 'px', width: drop.ghost.w + 'px', height: drop.ghost.h + 'px' });
        g.appendChild(h('span', null, `${drop.x}dp, ${drop.y}dp`));
        s.overlay.appendChild(g);
      } else if (drop.line) {
        const ln = h('div', { class: 'dc-insert' + (drop.line.horizontal ? ' vertical' : '') });
        let r;
        if (drop.line.ref) { r = this.rectIn(drop.line.ref, s); }
        else if (drop.line.last) { const lr = this.rectIn(drop.line.last, s); r = drop.line.horizontal ? { x: lr.x + lr.w, y: lr.y, w: 0, h: lr.h } : { x: lr.x, y: lr.y + lr.h, w: lr.w, h: 0 }; }
        else r = { x: box.x + 4, y: box.y + 4, w: box.w - 8, h: box.h - 8 };
        if (drop.line.horizontal) Object.assign(ln.style, { left: r.x - 1 + 'px', top: r.y + 'px', height: Math.max(16, r.h) + 'px' });
        else Object.assign(ln.style, { left: r.x + 'px', top: r.y - 1 + 'px', width: Math.max(24, drop.line.ref || drop.line.last ? r.w : box.w - 8) + 'px' });
        s.overlay.appendChild(ln);
      } else if (drop.gravity) {
        const g = h('div', { class: 'dc-gravity' }, drop.gravity);
        Object.assign(g.style, { left: box.x + 4 + 'px', top: box.y + 4 + 'px' });
        s.overlay.appendChild(g);
      }
    }

    clearDrop() { this.screens.forEach(s => s.overlay.querySelectorAll('.dc-drop-target, .dc-ghost, .dc-insert, .dc-gravity').forEach(x => x.remove())); }

    performDrop(drop, d) {
      const ed = this.ed;
      let node;
      const { container, kind } = drop;
      let index = drop.index;
      if (d.type === 'palette') {
        const item = CC.widgets.paletteItem(d.id);
        if (!item) return;
        node = CC.widgets.createNode(item, ed.root);
      } else {
        node = this.uidMap.get(d.uid);
        if (!node || node === ed.root) return;
        const oldParent = ed.parentOf(node);
        const oldIndex = ed.detach(node);
        if (oldParent === container && oldIndex < index) index--;
        if (oldParent !== container) ed.cleanLayoutAttrs(node, container);
      }
      if (kind === 'constraint') {
        for (const k of Object.keys(node.attrs)) if (/^app:layout_constraint(Start|End|Left|Right|Top|Bottom|Baseline)_to|_bias$|_chainStyle$/.test(k) || /^android:layout_margin/.test(k)) delete node.attrs[k];
        node.attrs['app:layout_constraintStart_toStartOf'] = 'parent';
        node.attrs['app:layout_constraintTop_toTopOf'] = 'parent';
        if (drop.x) node.attrs['android:layout_marginStart'] = drop.x + 'dp';
        if (drop.y) node.attrs['android:layout_marginTop'] = drop.y + 'dp';
        if (node.attrs['android:layout_width'] === 'match_parent') { node.attrs['android:layout_width'] = '0dp'; node.attrs['app:layout_constraintEnd_toEndOf'] = 'parent'; }
        // ograniczenia z innych widoków wskazujące na przenoszony węzeł pozostają
      } else if (kind === 'relative') {
        for (const k of Object.keys(node.attrs)) if (/^android:layout_(alignParent|center|below|above|toEndOf|toStartOf|toLeftOf|toRightOf|margin)/.test(k)) delete node.attrs[k];
        node.attrs['android:layout_alignParentStart'] = 'true';
        node.attrs['android:layout_alignParentTop'] = 'true';
        if (drop.x) node.attrs['android:layout_marginStart'] = drop.x + 'dp';
        if (drop.y) node.attrs['android:layout_marginTop'] = drop.y + 'dp';
      } else if (kind === 'frame') {
        if (drop.gravity && drop.gravity !== 'top|start') node.attrs['android:layout_gravity'] = drop.gravity;
        else delete node.attrs['android:layout_gravity'];
      }
      ed.insertNode(node, container, index);
      ed.selected = node;
      ed.commit();
      CC.bus.emit('status', t('status.dropped', { name: X().idOf(node) || X().shortTag(node.tag) }));
    }
  }

  CC.designer = CC.designer || {};
  CC.designer.Canvas = Canvas;
})();
