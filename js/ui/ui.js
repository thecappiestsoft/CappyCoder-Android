/*
 * ui/ui.js – wspólne elementy interfejsu: okna dialogowe, menu kontekstowe, powiadomienia, pytania (prompt).
 */
(function () {
  'use strict';
  const CC = window.CC;
  const { h, icon } = CC.util;
  const t = (k, p) => CC.t(k, p);

  CC.ui = {
    /** dialog({title, body: string|Node, buttons:[{label, primary, onClick → false aby nie zamykać}], wide}) */
    dialog(opts) {
      const scrim = h('div', { class: 'modal-scrim' });
      const box = h('div', { class: 'modal' + (opts.wide ? ' wide' : '') });
      const close = () => { scrim.remove(); document.removeEventListener('keydown', onKey); if (opts.onClose) opts.onClose(); };
      const head = h('div', { class: 'modal-head' }, h('span', null, opts.title || ''), h('button', { class: 'icon-btn', html: icon('close', 14), onclick: close, title: t('dialog.close') }));
      const body = h('div', { class: 'modal-body' });
      if (typeof opts.body === 'string') body.appendChild(h('p', null, opts.body)); else if (opts.body) body.appendChild(opts.body);
      const foot = h('div', { class: 'modal-foot' });
      (opts.buttons || [{ label: 'OK', primary: true }]).forEach(b => {
        const btn = h('button', { class: 'btn' + (b.primary ? ' primary' : '') + (b.danger ? ' danger' : '') }, b.label);
        btn.addEventListener('click', async () => {
          const r = b.onClick ? await b.onClick() : undefined;
          if (r !== false) close();
        });
        foot.appendChild(btn);
      });
      box.append(head, body, foot);
      scrim.appendChild(box);
      scrim.addEventListener('pointerdown', e => { if (e.target === scrim) close(); });
      const onKey = e => {
        if (e.key === 'Escape') close();
        if (e.key === 'Enter' && !e.target.closest('textarea') && opts.enterSubmits !== false) {
          const p = foot.querySelector('.btn.primary');
          if (p) { e.preventDefault(); p.click(); }
        }
      };
      document.addEventListener('keydown', onKey);
      document.body.appendChild(scrim);
      const first = body.querySelector('input, select, textarea');
      if (first) setTimeout(() => first.focus(), 30);
      return { close, el: box };
    },

    prompt(title, label, value, onOk) {
      const input = h('input', { class: 'field', value: value || '', spellcheck: 'false' });
      const body = h('div', { class: 'form' }, h('label', null, label, input));
      CC.ui.dialog({ title, body, buttons: [{ label: t('dialog.cancel') }, { label: 'OK', primary: true, onClick: () => onOk(input.value.trim()) }] });
      setTimeout(() => { input.focus(); input.select(); }, 40);
    },

    confirm(title, text, onOk, danger) {
      CC.ui.dialog({ title, body: text, buttons: [{ label: t('dialog.cancel') }, { label: 'OK', primary: true, danger, onClick: onOk }] });
    },

    /** Menu kontekstowe: items = [{label, key, disabled, fn} | '-'] */
    menu(x, y, items) {
      CC.ui.closeMenus();
      const m = h('div', { class: 'ctx-menu' });
      items.forEach(it => {
        if (it === '-') { m.appendChild(h('div', { class: 'ctx-sep' })); return; }
        const row = h('div', { class: 'ctx-item' + (it.disabled ? ' disabled' : '') }, h('span', null, it.label), it.key ? h('span', { class: 'ctx-key' }, it.key) : null);
        if (!it.disabled) row.addEventListener('click', () => { CC.ui.closeMenus(); it.fn(); });
        m.appendChild(row);
      });
      document.body.appendChild(m);
      const r = m.getBoundingClientRect();
      m.style.left = Math.min(x, window.innerWidth - r.width - 4) + 'px';
      m.style.top = Math.min(y, window.innerHeight - r.height - 4) + 'px';
      setTimeout(() => document.addEventListener('pointerdown', CC.ui._outside, { once: true }), 0);
    },

    _outside(e) { if (!e.target.closest('.ctx-menu')) CC.ui.closeMenus(); else document.addEventListener('pointerdown', CC.ui._outside, { once: true }); },

    closeMenus() { document.querySelectorAll('.ctx-menu').forEach(m => m.remove()); },

    toast(text) {
      let wrap = document.querySelector('.ide-toasts');
      if (!wrap) { wrap = h('div', { class: 'ide-toasts' }); document.body.appendChild(wrap); }
      const el = h('div', { class: 'ide-toast' }, text);
      wrap.appendChild(el);
      setTimeout(() => el.classList.add('out'), 2600);
      setTimeout(() => el.remove(), 3000);
    }
  };

  CC.bus.on('status', msg => {
    const s = document.getElementById('statusMsg');
    if (s) { s.textContent = msg; clearTimeout(CC.ui._st); CC.ui._st = setTimeout(() => { s.textContent = ''; }, 4000); }
  });
})();
