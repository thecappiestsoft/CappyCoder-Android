/*
 * ui/wings.js – „skrzydełka”: małe uchwyty na krawędziach paneli do zwijania i rozwijania
 * (Project, Running Devices, dolne okna narzędziowe, a w edytorze układu – Paleta/Drzewo i Atrybuty).
 * Zwinięty panel zostawia widoczne skrzydełko, więc łatwo go przywrócić.
 */
(function () {
  'use strict';
  const CC = window.CC;
  const { h, icon } = CC.util;
  const t = (k, p) => CC.t(k, p);

  /** side: kierunek, w którym panel się zwija ('left' | 'right' | 'down'). */
  function wing(side, isOpen, toggle, titleKey) {
    const arrows = { left: ['chevL', 'chevR'], right: ['chevR', 'chevL'], down: ['chevD', 'chevU'] };
    const b = h('button', { class: 'wing wing-' + side, type: 'button' });
    const paint = () => {
      const open = isOpen();
      b.innerHTML = icon(arrows[side][open ? 0 : 1], 12);
      b.title = t(open ? 'wing.hide' : 'wing.show', { name: t(titleKey) });
      b.setAttribute('aria-expanded', String(open));
      b.classList.toggle('closed', !open);
    };
    b.addEventListener('pointerdown', e => e.stopPropagation());
    b.addEventListener('click', e => { e.stopPropagation(); toggle(); paint(); });
    b.paint = paint;
    paint();
    return b;
  }

  const W = CC.wings = {
    list: [],
    init() {
      const left = document.getElementById('leftPanel');
      const btnProject = document.getElementById('btnProject');
      const lr = document.getElementById('leftResizer');
      const rr = document.getElementById('rightResizer');
      const br = document.getElementById('bottomResizer');
      const add = w => { W.list.push(w); return w; };
      lr.appendChild(add(wing('left', () => !left.classList.contains('hidden'), () => btnProject.click(), 'tool.project')));
      rr.appendChild(add(wing('right', () => CC.tools.rightOpen, () => { CC.tools.rightOpen = !CC.tools.rightOpen; CC.tools.apply(); }, 'tool.running')));
      br.appendChild(add(wing('down', () => CC.tools.bottomOpen, () => { CC.tools.bottomOpen = !CC.tools.bottomOpen; CC.tools.apply(); }, 'tool.bottom')));
      const repaint = () => W.list.forEach(w => w.isConnected && w.paint());
      new MutationObserver(repaint).observe(left, { attributes: true, attributeFilter: ['class'] });
      ['tools:changed', 'lang'].forEach(e => CC.bus.on(e, repaint));
    },

    /** Skrzydełka w edytorze układu (Paleta+Drzewo z lewej, Atrybuty z prawej). */
    designer(le) {
      const narrow = window.innerWidth < 760;
      const st = narrow ? { left: true, right: true } : CC.util.store.get('cc.le.collapsed', { left: false, right: false });
      const apply = () => { le.main.classList.toggle('no-left', st.left); le.main.classList.toggle('no-right', st.right); if (!narrow) CC.util.store.set('cc.le.collapsed', st); requestAnimationFrame(() => le.canvas && le.canvas.applyZoom()); };
      const wl = wing('left', () => !st.left, () => { st.left = !st.left; apply(); }, 'wing.palette');
      const wr = wing('right', () => !st.right, () => { st.right = !st.right; apply(); }, 'le.attributes');
      const colL = h('div', { class: 'le-wing left' }, wl);
      const colR = h('div', { class: 'le-wing right' }, wr);
      le.main.insertBefore(colL, le.center);
      le.main.insertBefore(colR, le.right);
      CC.bus.on('lang', () => { wl.paint(); wr.paint(); });
      apply();
    }
  };
})();
