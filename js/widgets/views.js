/*
 * widgets/views.js – wygląd poszczególnych kontrolek Androida (Material 3).
 * Każda definicja: render(R, node) → { el, slot?, kind?, after? }
 * Elementy otrzymują kontroler el.cc używany przez symulację (getText/setText/checked/progress...).
 */
(function () {
  'use strict';
  const CC = window.CC;
  const { h } = CC.util;
  const RD = () => CC.renderer;

  const A = (node, n) => node.attrs['android:' + n];
  const APP = (node, n) => node.attrs['app:' + n];
  const at = (R, node, n) => RD().attr(R, node, n);
  const txt = (R, node, n) => RD().resolveText(R, at(R, node, n));

  /* ---------- Ikony systemowe (uproszczone wektory 24x24) ---------- */
  const SYS_ICONS = {
    add: 'M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6z',
    delete: 'M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6zM19 4h-3.5l-1-1h-5l-1 1H5v2h14z',
    edit: 'M3 17.25V21h3.75L17.81 9.94l-3.75-3.75zM20.71 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75z',
    search: 'M15.5 14h-.79l-.28-.27A6.5 6.5 0 1 0 9.5 16a6.47 6.47 0 0 0 4.23-1.57l.27.28v.79l5 4.99L20.49 19zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14',
    send: 'M2.01 21 23 12 2.01 3 2 10l15 2-15 2z',
    share: 'M18 16.08c-.76 0-1.44.3-1.96.77L8.91 12.7a2.7 2.7 0 0 0 0-1.39l7.05-4.11A2.99 2.99 0 1 0 15 5c0 .24.04.47.09.7L8.04 9.81a3 3 0 1 0 0 4.38l7.12 4.16c-.05.21-.08.43-.08.65A2.92 2.92 0 1 0 18 16.08',
    camera: 'M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4M9 2 7.17 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-3.17L15 2z',
    call: 'M6.62 10.79a15.15 15.15 0 0 0 6.59 6.59l2.2-2.2a1 1 0 0 1 1.02-.24c1.12.37 2.33.57 3.57.57a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1.02z',
    info: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20m1 15h-2v-6h2zm0-8h-2V7h2z',
    close: 'M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z',
    menu: 'M3 18h18v-2H3zm0-5h18v-2H3zm0-7v2h18V6z',
    more: 'M12 8a2 2 0 1 0 0-4 2 2 0 0 0 0 4m0 2a2 2 0 1 0 0 4 2 2 0 0 0 0-4m0 6a2 2 0 1 0 0 4 2 2 0 0 0 0-4',
    star: 'M12 17.27 18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z',
    home: 'M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z',
    settings: 'M19.14 12.94a7.07 7.07 0 0 0 0-1.88l2.03-1.58a.5.5 0 0 0 .12-.61l-1.92-3.32a.5.5 0 0 0-.59-.22l-2.39.96a7 7 0 0 0-1.62-.94l-.36-2.54a.48.48 0 0 0-.48-.41h-3.84a.48.48 0 0 0-.47.41l-.36 2.54a7.3 7.3 0 0 0-1.62.94l-2.39-.96a.48.48 0 0 0-.59.22L2.74 8.87a.47.47 0 0 0 .12.61l2.03 1.58a7 7 0 0 0 0 1.88l-2.03 1.58a.5.5 0 0 0-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54a7 7 0 0 0 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32a.47.47 0 0 0-.12-.61zM12 15.6a3.6 3.6 0 1 1 0-7.2 3.6 3.6 0 0 1 0 7.2',
    back: 'M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20z',
    favorite: 'M12 21.35 10.55 20.03C5.4 15.36 2 12.28 2 8.5A5.45 5.45 0 0 1 7.5 3c1.74 0 3.41.81 4.5 2.09A6 6 0 0 1 16.5 3 5.45 5.45 0 0 1 22 8.5c0 3.78-3.4 6.86-8.55 11.54z',
    person: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8m0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4',
    image: 'M21 19V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2M8.5 13.5l2.5 3.01L14.5 12l4.5 6H5z',
    play: 'M8 5v14l11-7z',
    check: 'M9 16.17 4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z',
    dropdown: 'M7 10l5 5 5-5z',
    android: 'M6 18c0 .55.45 1 1 1h1v3.5a1.5 1.5 0 0 0 3 0V19h2v3.5a1.5 1.5 0 0 0 3 0V19h1c.55 0 1-.45 1-1V8H6zM3.5 8A1.5 1.5 0 0 0 2 9.5v7a1.5 1.5 0 0 0 3 0v-7A1.5 1.5 0 0 0 3.5 8m17 0A1.5 1.5 0 0 0 19 9.5v7a1.5 1.5 0 0 0 3 0v-7A1.5 1.5 0 0 0 20.5 8m-4.97-5.84 1.3-1.3a.5.5 0 0 0-.7-.7l-1.48 1.48A5.8 5.8 0 0 0 12 1c-.96 0-1.86.23-2.66.63L7.85.15a.5.5 0 0 0-.7.7l1.31 1.31A5.98 5.98 0 0 0 6 7h12a5.98 5.98 0 0 0-2.47-4.84M10 5H9V4h1zm5 0h-1V4h1z'
  };

  function sysIconFor(ref) {
    const name = String(ref || '').replace(/^@(?:android:)?(?:drawable|mipmap)\//, '').replace(/^(ic_menu_|ic_|baseline_|outline_|btn_)/, '').replace(/_(24|black|white)\w*$/, '');
    if (/star/.test(name)) return 'star';
    const map = { add: 'add', plus: 'add', delete: 'delete', remove: 'delete', edit: 'edit', search: 'search', send: 'send', share: 'share', camera: 'camera', call: 'call', info: 'info', close: 'close', clear: 'close', menu: 'menu', more: 'more', more_vert: 'more', home: 'home', settings: 'settings', preferences: 'settings', manage: 'settings', back: 'back', arrow_back: 'back', favorite: 'favorite', heart: 'favorite', person: 'person', account: 'person', gallery: 'image', image: 'image', report_image: 'image', play: 'play', media_play: 'play', check: 'check', done: 'check' };
    return map[name] || null;
  }

  function iconSvg(path, color, size) {
    return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" style="display:block"><path d="${path}" fill="${color}"/></svg>`;
  }

  /* ---------- Drawable z projektu → SVG / data URL ---------- */

  function vectorToSvg(R, text) {
    const doc = new DOMParser().parseFromString(text, 'application/xml');
    const root = doc.documentElement;
    if (!root || doc.querySelector('parsererror')) return null;
    const g = (el, n) => el.getAttribute('android:' + n);
    if (root.tagName === 'vector') {
      const vw = g(root, 'viewportWidth') || 24, vh = g(root, 'viewportHeight') || 24;
      const tint = RD().resolveColor(R, g(root, 'tint'));
      let body = '';
      root.querySelectorAll('path').forEach(p => {
        const fill = tint || RD().resolveColor(R, g(p, 'fillColor')) || 'none';
        const stroke = RD().resolveColor(R, g(p, 'strokeColor'));
        body += `<path d="${g(p, 'pathData') || ''}" fill="${fill}"${stroke ? ` stroke="${stroke}" stroke-width="${g(p, 'strokeWidth') || 1}" stroke-linecap="${g(p, 'strokeLineCap') || 'butt'}"` : ''}/>`;
      });
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${vw} ${vh}" preserveAspectRatio="none">${body}</svg>`;
    }
    if (root.tagName === 'shape') {
      const solid = root.querySelector('solid');
      const corners = root.querySelector('corners');
      const stroke = root.querySelector('stroke');
      const grad = root.querySelector('gradient');
      const r = corners ? RD().dp(R, g(corners, 'radius'), 0) : 0;
      const oval = g(root, 'shape') === 'oval';
      let fill = solid ? RD().resolveColor(R, g(solid, 'color')) : 'none';
      let defs = '';
      if (grad) {
        defs = `<defs><linearGradient id="g" x1="0" y1="0" x2="${g(grad, 'angle') === '90' ? 0 : 1}" y2="${g(grad, 'angle') === '90' ? 1 : 0}"><stop offset="0" stop-color="${RD().resolveColor(R, g(grad, 'startColor')) || '#fff'}"/><stop offset="1" stop-color="${RD().resolveColor(R, g(grad, 'endColor')) || '#000'}"/></linearGradient></defs>`;
        fill = 'url(#g)';
      }
      const sw = stroke ? RD().dp(R, g(stroke, 'width'), 1) : 0;
      const sc = stroke ? RD().resolveColor(R, g(stroke, 'color')) : null;
      const shape = oval
        ? `<ellipse cx="50" cy="50" rx="${50 - sw / 2}" ry="${50 - sw / 2}" fill="${fill}"${sc ? ` stroke="${sc}" stroke-width="${sw}"` : ''}/>`
        : `<rect x="${sw / 2}" y="${sw / 2}" width="${100 - sw}" height="${100 - sw}" rx="${r}" fill="${fill}"${sc ? ` stroke="${sc}" stroke-width="${sw}"` : ''}/>`;
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" preserveAspectRatio="none">${defs}${shape}</svg>`;
    }
    return null;
  }

  function findResFile(type, name) {
    const files = CC.project.files;
    return Object.keys(files).find(p => new RegExp(`/res/${type}(-[\\w-]+)?/${name}\\.(xml|png|jpg|jpeg|webp|gif)$`).test(p));
  }

  function drawableSvg(R, ref) {
    const m = /^@(drawable|mipmap)\/(\w+)$/.exec(ref || '');
    if (!m) return null;
    let [, type, name] = m;
    if (type === 'mipmap' && /ic_launcher/.test(name)) {
      const bg = findResFile('drawable', 'ic_launcher_background');
      const fg = findResFile('drawable', 'ic_launcher_foreground');
      const bgs = bg ? vectorToSvg(R, CC.project.files[bg]) : null;
      const fgs = fg ? vectorToSvg(R, CC.project.files[fg]) : null;
      if (!fgs) return null;
      const inner = s => s.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 108 108"><clipPath id="c"><circle cx="54" cy="54" r="54"/></clipPath><g clip-path="url(#c)">${bgs ? inner(bgs) : '<rect width="108" height="108" fill="#3DDC84"/>'}${inner(fgs)}</g></svg>`;
    }
    const path = findResFile(type, name);
    if (!path || !path.endsWith('.xml')) return null;
    return vectorToSvg(R, CC.project.files[path]);
  }

  /** URL obrazka dla atrybutu src/background (svg lub raster z projektu). */
  function drawableUrl(R, ref) {
    const svg = drawableSvg(R, ref);
    if (svg) return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
    const m = /^@(drawable|mipmap)\/(\w+)$/.exec(ref || '');
    if (m) {
      const p = findResFile(m[1], m[2]);
      if (p && String(CC.project.files[p]).startsWith('data:')) return CC.project.files[p];
    }
    return null;
  }

  /* ---------- Kontrolery dla symulacji ---------- */

  function textCtl(el, span, onChange) {
    el.cc = Object.assign(el.cc || {}, {
      getText: () => span.textContent,
      setText: v => { span.textContent = v; onChange && onChange(v); }
    });
  }

  function emit(el, type, detail) { el.dispatchEvent(new CustomEvent(type, { detail, bubbles: false })); }

  /* ---------- Definicje widoków ---------- */
  const defs = {};
  const def = (names, d) => names.split(',').forEach(n => { defs[n.trim()] = d; });

  // ---- Tekst ----
  def('TextView,CheckedTextView,MaterialTextView,TextClock', {
    render(R, node) {
      const el = h('div', { class: 'w-text' });
      const span = h('span', { class: 'w-label' });
      let text = txt(R, node, 'text');
      if (CC.layoutXml.shortTag(node.tag) === 'TextClock') {
        const now = new Date();
        text = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
        if (R.interactive) setInterval(() => { const d = new Date(); span.textContent = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }, 10000);
      }
      if (!text && R.design && !at(R, node, 'hint')) text = '';
      span.textContent = text || txt(R, node, 'hint');
      if (!text && at(R, node, 'hint')) span.classList.add('hint');
      el.appendChild(span);
      RD().applyText(R, el, node, { size: 14, color: R.colors.onSurfaceVariant });
      RD().applyContentGravity(R, el, node, 'start', 'start');
      const dl = at(R, node, 'drawableStart') || at(R, node, 'drawableLeft');
      if (dl) {
        const ic = sysIconFor(dl);
        if (ic) { const i = h('span', { class: 'w-drawable', html: iconSvg(SYS_ICONS[ic], 'currentColor', 20) }); el.insertBefore(i, span); }
      }
      textCtl(el, span);
      return { el };
    }
  });

  function inputType(node) { return A(node, 'inputType') || ''; }

  def('EditText,AppCompatEditText,TextInputEditText,AutoCompleteTextView,MultiAutoCompleteTextView', {
    render(R, node) {
      const inTil = !!node._inTil;
      const it = inputType(node);
      const multi = /textMultiLine/.test(it) || parseInt(A(node, 'lines') || A(node, 'minLines') || '1', 10) > 1;
      const el = h('div', { class: 'w-edit' + (inTil ? ' in-til' : '') + (multi ? ' multi' : '') });
      const text = txt(R, node, 'text');
      const hint = inTil ? '' : txt(R, node, 'hint');
      let field;
      if (R.interactive) {
        field = multi ? h('textarea', { rows: A(node, 'lines') || 3 }) : h('input', { type: /Password/.test(it) ? 'password' : /number/.test(it) ? 'text' : /Email/.test(it) ? 'email' : /phone/.test(it) ? 'tel' : 'text', inputmode: /number/.test(it) ? 'decimal' : /phone/.test(it) ? 'tel' : null });
        field.value = text;
        field.placeholder = hint;
        field.addEventListener('input', () => emit(el, 'cc-text', field.value));
        el.cc = {
          getText: () => field.value,
          setText: v => { field.value = v; emit(el, 'cc-text', v); },
          setError: msg => { el.classList.toggle('error', !!msg); el.dataset.error = msg || ''; if (el.closest('.v-TextInputLayout')) { const t = el.closest('.v-TextInputLayout'); t.classList.toggle('error', !!msg); const e = t.querySelector('.til-err'); if (e) e.textContent = msg || ''; } },
          input: field
        };
      } else {
        field = h('span', { class: 'w-edit-text' + (text ? '' : ' hint') }, text ? (/Password/.test(it) ? '•'.repeat(text.length) : text) : hint);
        el.cc = { getText: () => text, setText: () => {} };
      }
      el.appendChild(field);
      RD().applyText(R, field, node, { size: 16, color: R.colors.onSurface });
      if (A(node, 'gravity') && /center/.test(A(node, 'gravity'))) field.style.textAlign = 'center';
      return { el };
    }
  });

  def('TextInputLayout', {
    container: true,
    render(R, node) {
      const style = node.attrs.style || '';
      const outlined = /Outlined/.test(style);
      const el = h('div', { class: 'w-til ' + (outlined ? 'outlined' : 'filled') });
      const hint = txt(R, node, 'hint');
      // czy dziecko ma tekst?
      const child = node.children[0];
      const childText = child ? txt(R, child, 'text') : '';
      if (childText) el.classList.add('has-value');
      const box = h('div', { class: 'til-box' });
      const label = h('label', { class: 'til-label' }, hint);
      box.appendChild(label);
      el.appendChild(box);
      const helper = APP(node, 'helperText');
      el.appendChild(h('div', { class: 'til-err' }));
      if (helper) el.appendChild(h('div', { class: 'til-helper' }, RD().resolveText(R, helper)));
      node.children.forEach(c => { c._inTil = true; });
      return {
        el, slot: box, kind: 'linear-v',
        after(e) {
          const input = e.querySelector('input,textarea');
          if (input) {
            const upd = () => e.classList.toggle('has-value', !!input.value);
            input.addEventListener('input', upd);
            input.addEventListener('focus', () => e.classList.add('focused'));
            input.addEventListener('blur', () => e.classList.remove('focused'));
            upd();
          }
        }
      };
    }
  });

  // ---- Przyciski ----
  def('Button,MaterialButton,AppCompatButton', {
    render(R, node) {
      const style = node.attrs.style || '';
      let variant = 'filled';
      if (/Outlined/.test(style)) variant = 'outlined';
      else if (/TextButton/.test(style) || /borderless/i.test(style)) variant = 'text';
      else if (/Tonal/.test(style)) variant = 'tonal';
      else if (/Elevated/.test(style)) variant = 'elevated';
      if (/IconButton/.test(style)) variant += ' icon-btn';
      const el = h('div', { class: 'w-button ' + variant, role: 'button' });
      const icon = APP(node, 'icon');
      if (icon) {
        const ic = sysIconFor(icon);
        el.appendChild(h('span', { class: 'w-btn-icon', html: iconSvg(SYS_ICONS[ic || 'add'], 'currentColor', 18) }));
      }
      const span = h('span', { class: 'w-label' }, txt(R, node, 'text'));
      el.appendChild(span);
      RD().applyText(R, el, node, { size: 14, weight: 500 });
      RD().applyContentGravity(R, el, node, 'center', 'center');
      const tint = RD().resolveColor(R, at(R, node, 'backgroundTint') || APP(node, 'backgroundTint'));
      if (tint) el.style.setProperty('--tint', tint);
      const corner = RD().dp(R, APP(node, 'cornerRadius'));
      if (corner != null) el.style.setProperty('--radius', corner + 'px');
      const stroke = RD().resolveColor(R, APP(node, 'strokeColor'));
      if (stroke) el.style.setProperty('--stroke', stroke);
      textCtl(el, span);
      return { el };
    }
  });

  def('ImageButton,AppCompatImageButton', {
    render(R, node) {
      const el = h('div', { class: 'w-imagebutton', role: 'button' });
      const src = at(R, node, 'src') || APP(node, 'srcCompat') || node.attrs['tools:srcCompat'];
      el.appendChild(imageContent(R, src, R.colors.onSurfaceVariant, 24));
      const bg = at(R, node, 'background');
      if (bg && /selectableItemBackground/.test(bg)) el.classList.add('borderless');
      const tint = RD().resolveColor(R, at(R, node, 'tint') || APP(node, 'tint'));
      if (tint) el.style.color = tint;
      return { el };
    }
  });

  def('FloatingActionButton,ExtendedFloatingActionButton', {
    render(R, node) {
      const ext = /Extended/.test(node.tag);
      const size = APP(node, 'fabSize') === 'mini' ? 'mini' : '';
      const el = h('div', { class: 'w-fab ' + size + (ext ? ' extended' : ''), role: 'button' });
      const src = at(R, node, 'src') || APP(node, 'srcCompat') || APP(node, 'icon');
      const ic = sysIconFor(src) || 'add';
      el.appendChild(h('span', { html: iconSvg(SYS_ICONS[ic], 'currentColor', 24) }));
      if (ext) { const s = h('span', { class: 'w-label' }, txt(R, node, 'text')); el.appendChild(s); textCtl(el, s); }
      const tint = RD().resolveColor(R, at(R, node, 'backgroundTint') || APP(node, 'backgroundTint'));
      if (tint) el.style.setProperty('--tint', tint);
      return { el };
    }
  });

  function checkable(kind) {
    return {
      render(R, node) {
        const checked = at(R, node, 'checked') === 'true';
        const el = h('div', { class: `w-check w-${kind}` + (checked ? ' checked' : ''), role: kind });
        const mark = h('span', { class: 'mark' });
        const span = h('span', { class: 'w-label' }, txt(R, node, 'text'));
        if (kind === 'switch') { el.appendChild(span); el.appendChild(mark); mark.appendChild(h('span', { class: 'thumb' })); }
        else { el.appendChild(mark); el.appendChild(span); }
        RD().applyText(R, span, node, { size: 14, color: R.colors.onSurface });
        if (kind === 'switch') { const w = A(node, 'layout_width'); if (w === 'match_parent') el.classList.add('spread'); }
        const setChecked = (v, user) => {
          v = !!v;
          if (el.classList.contains('checked') === v) return;
          el.classList.toggle('checked', v);
          emit(el, 'cc-checked', { checked: v, user });
        };
        el.cc = { getText: () => span.textContent, setText: v => { span.textContent = v; }, isChecked: () => el.classList.contains('checked'), setChecked };
        if (R.interactive) {
          el.addEventListener('click', () => {
            if (el.classList.contains('disabled')) return;
            if (kind === 'radio') {
              if (el.classList.contains('checked')) return;
              const group = el.parentElement && el.parentElement.closest('.v-RadioGroup');
              if (group) group.querySelectorAll('.w-radio.checked').forEach(r => r !== el && r.cc.setChecked(false, true));
              setChecked(true, true);
              if (group) emit(group, 'cc-group', { id: el.dataset.id });
            } else setChecked(!el.classList.contains('checked'), true);
          });
        }
        return { el };
      }
    };
  }
  def('CheckBox,MaterialCheckBox,AppCompatCheckBox', checkable('checkbox'));
  def('RadioButton,MaterialRadioButton,AppCompatRadioButton', checkable('radio'));
  def('Switch,SwitchCompat,SwitchMaterial,MaterialSwitch', checkable('switch'));

  def('ToggleButton', {
    render(R, node) {
      const checked = at(R, node, 'checked') === 'true';
      const on = txt(R, node, 'textOn') || 'ON', off = txt(R, node, 'textOff') || 'OFF';
      const el = h('div', { class: 'w-toggle' + (checked ? ' checked' : ''), role: 'button' });
      const span = h('span', { class: 'w-label' }, checked ? on : off);
      el.appendChild(span);
      el.appendChild(h('span', { class: 'bar' }));
      RD().applyText(R, el, node, { size: 14, weight: 500 });
      const setChecked = (v, user) => { el.classList.toggle('checked', !!v); span.textContent = v ? on : off; emit(el, 'cc-checked', { checked: !!v, user }); };
      el.cc = { isChecked: () => el.classList.contains('checked'), setChecked, getText: () => span.textContent, setText: v => { span.textContent = v; } };
      if (R.interactive) el.addEventListener('click', () => setChecked(!el.classList.contains('checked'), true));
      return { el };
    }
  });

  def('RadioGroup', {
    container: true,
    render(R, node) {
      const el = h('div', { class: 'w-radiogroup' });
      el.cc = { checkedId: () => { const c = el.querySelector(':scope > .w-radio.checked'); return c ? c.dataset.id : null; } };
      return { el };
    }
  });

  def('Chip', {
    render(R, node) {
      const style = node.attrs.style || '';
      const checkableChip = /Filter|Choice/.test(style) || A(node, 'checkable') === 'true';
      const checked = A(node, 'checked') === 'true';
      const el = h('div', { class: 'w-chip' + (checked ? ' checked' : '') + (checkableChip ? ' filter' : ''), role: 'button' });
      el.appendChild(h('span', { class: 'chip-check', html: iconSvg(SYS_ICONS.check, 'currentColor', 18) }));
      const span = h('span', { class: 'w-label' }, txt(R, node, 'text'));
      el.appendChild(span);
      if (APP(node, 'closeIconVisible') === 'true') el.appendChild(h('span', { class: 'chip-close', html: iconSvg(SYS_ICONS.close, 'currentColor', 16) }));
      const setChecked = (v, user) => { el.classList.toggle('checked', !!v); emit(el, 'cc-checked', { checked: !!v, user }); };
      el.cc = { getText: () => span.textContent, setText: v => { span.textContent = v; }, isChecked: () => el.classList.contains('checked'), setChecked };
      if (R.interactive) el.addEventListener('click', () => setChecked(!el.classList.contains('checked'), true));
      return { el };
    }
  });

  def('ChipGroup', { container: true, render() { return { el: h('div', { class: 'w-chipgroup' }) }; } });

  // ---- Obrazy ----
  function imageContent(R, src, color, size) {
    const url = drawableUrl(R, src);
    if (url) return h('img', { src: url, alt: '', draggable: 'false' });
    const ic = sysIconFor(src);
    if (ic) {
      const col = ic === 'star' ? '#F9A825' : color;
      return h('span', { class: 'sys-ic', html: iconSvg(SYS_ICONS[ic], col, size) });
    }
    return h('span', { class: 'sys-ic placeholder', html: iconSvg(SYS_ICONS.image, color, size) });
  }

  def('ImageView,AppCompatImageView,ShapeableImageView', {
    render(R, node) {
      const src = at(R, node, 'src') || APP(node, 'srcCompat') || node.attrs['tools:srcCompat'] || node.attrs['tools:src'];
      const el = h('div', { class: 'w-image' + (src ? '' : ' empty') });
      const c = imageContent(R, src, R.colors.onSurfaceVariant, 48);
      el.appendChild(c);
      const st = A(node, 'scaleType') || 'fitCenter';
      if (c.tagName === 'IMG') c.style.objectFit = { centerCrop: 'cover', fitXY: 'fill', center: 'none', centerInside: 'scale-down' }[st] || 'contain';
      const tint = RD().resolveColor(R, at(R, node, 'tint') || APP(node, 'tint'));
      if (tint) el.style.color = tint;
      el.cc = { setImage: ref => { el.innerHTML = ''; el.appendChild(imageContent(R, ref, R.colors.onSurfaceVariant, 48)); } };
      return { el };
    }
  });

  def('VideoView', { render() { return { el: h('div', { class: 'w-video', html: iconSvg(SYS_ICONS.play, '#fff', 48) }) }; } });

  def('WebView', {
    render(R, node) {
      const el = h('div', { class: 'w-web' }, h('span', { class: 'w-placeholder-label' }, 'WebView'));
      el.cc = {
        loadUrl(url) {
          el.innerHTML = '';
          el.appendChild(h('iframe', { src: url, sandbox: 'allow-scripts allow-same-origin allow-forms', referrerpolicy: 'no-referrer' }));
        },
        loadData(html) { el.innerHTML = ''; el.appendChild(h('iframe', { srcdoc: html, sandbox: '' })); }
      };
      return { el };
    }
  });

  // ---- Postęp ----
  def('ProgressBar,CircularProgressIndicator,LinearProgressIndicator,ContentLoadingProgressBar', {
    render(R, node) {
      const style = node.attrs.style || '';
      const horizontal = /Horizontal/.test(style) || /Linear/.test(node.tag);
      let max = parseFloat(A(node, 'max') || '100');
      let progress = parseFloat(at(R, node, 'progress') || '0');
      const indeterminate = A(node, 'indeterminate') === 'true' || (!horizontal && A(node, 'indeterminate') !== 'false' && !/Circular/.test(node.tag)) || (/Circular/.test(node.tag) && A(node, 'indeterminate') === 'true');
      if (horizontal) {
        const el = h('div', { class: 'w-progress-h' + (A(node, 'indeterminate') === 'true' ? ' indeterminate' : '') });
        const fill = h('div', { class: 'fill' });
        el.appendChild(fill);
        const set = v => { progress = v; fill.style.width = (Math.max(0, Math.min(1, v / max)) * 100) + '%'; };
        set(progress);
        el.cc = { getProgress: () => progress, setProgress: set, getMax: () => max, setMax: m => { max = +m || 100; set(progress); } };
        return { el };
      }
      const el = h('div', { class: 'w-progress-c' + (indeterminate ? ' spin' : '') });
      el.innerHTML = `<svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="18" class="trk"/><circle cx="24" cy="24" r="18" class="arc"/></svg>`;
      const arc = el.querySelector('.arc');
      const set = v => { progress = v; const c = 2 * Math.PI * 18; arc.style.strokeDasharray = `${indeterminate ? c * 0.7 : c * Math.min(1, v / max)} ${c}`; };
      set(progress);
      el.cc = { getProgress: () => progress, setProgress: set, getMax: () => max, setMax: m => { max = +m || 100; set(progress); } };
      return { el };
    }
  });

  def('SeekBar,Slider,AppCompatSeekBar', {
    render(R, node) {
      const isSlider = /Slider/.test(node.tag);
      let max = parseFloat(isSlider ? (A(node, 'valueTo') || '100') : (A(node, 'max') || '100'));
      const min = parseFloat(isSlider ? (A(node, 'valueFrom') || '0') : (A(node, 'min') || '0'));
      const step = parseFloat(A(node, 'stepSize') || '1') || 1;
      let value = parseFloat(isSlider ? (A(node, 'value') || min) : (at(R, node, 'progress') || '0'));
      const discrete = /Discrete/.test(node.attrs.style || '');
      const el = h('div', { class: 'w-seek' + (isSlider ? ' slider' : '') + (discrete ? ' discrete' : '') });
      const input = h('input', { type: 'range', min, max, step, value });
      if (!R.interactive) input.tabIndex = -1;
      const paint = () => { const p = (value - min) / ((max - min) || 1) * 100; input.style.setProperty('--p', p + '%'); };
      paint();
      input.addEventListener('input', () => { value = parseFloat(input.value); paint(); emit(el, 'cc-progress', { progress: value, user: true }); });
      input.addEventListener('pointerdown', () => emit(el, 'cc-track', { start: true }));
      input.addEventListener('pointerup', () => emit(el, 'cc-track', { start: false }));
      el.appendChild(input);
      el.cc = { getProgress: () => value, setProgress: v => { value = +v; input.value = v; paint(); emit(el, 'cc-progress', { progress: value, user: false }); }, getMax: () => max, setMax: m => { max = +m; input.max = max; paint(); } };
      return { el };
    }
  });

  def('RatingBar,AppCompatRatingBar', {
    render(R, node) {
      const n = parseInt(A(node, 'numStars') || '5', 10);
      let rating = parseFloat(at(R, node, 'rating') || '0');
      const stepSize = parseFloat(A(node, 'stepSize') || '0.5');
      const small = /Small|Indicator/.test(node.attrs.style || '');
      const el = h('div', { class: 'w-rating' + (small ? ' small' : '') });
      const paint = () => {
        el.innerHTML = '';
        for (let i = 0; i < n; i++) {
          const fillPct = Math.max(0, Math.min(1, rating - i)) * 100;
          const s = h('span', { class: 'star', style: { '--f': fillPct + '%' } }, '★');
          s.dataset.i = i;
          el.appendChild(s);
        }
      };
      paint();
      el.cc = { getRating: () => rating, setRating: v => { rating = +v; paint(); emit(el, 'cc-rating', { rating, user: false }); } };
      if (R.interactive && A(node, 'isIndicator') !== 'true') {
        el.addEventListener('click', e => {
          const s = e.target.closest('.star');
          if (!s) return;
          const r = s.getBoundingClientRect();
          const frac = (e.clientX - r.left) / r.width;
          let v = +s.dataset.i + (stepSize <= 0.5 && frac < 0.5 ? 0.5 : 1);
          rating = v; paint(); emit(el, 'cc-rating', { rating, user: true });
        });
      }
      return { el };
    }
  });

  // ---- Listy i wybór ----
  function entriesOf(R, node) {
    const ref = A(node, 'entries') || node.attrs['tools:entries'];
    if (!ref) return null;
    const v = RD().resolveRef(R, ref);
    return Array.isArray(v) ? v : null;
  }

  def('Spinner,AppCompatSpinner', {
    render(R, node) {
      const items = entriesOf(R, node) || (R.design ? ['Item 1', 'Item 2', 'Item 3'] : []);
      const el = h('div', { class: 'w-spinner' });
      const span = h('span', { class: 'w-label' }, items[0] || '');
      el.appendChild(span);
      el.appendChild(h('span', { class: 'arrow', html: iconSvg(SYS_ICONS.dropdown, 'currentColor', 24) }));
      let selected = 0;
      let list = items.slice();
      let select = null;
      const rebuild = () => {
        if (!select) return;
        select.innerHTML = '';
        list.forEach((it, i) => select.appendChild(h('option', { value: i }, it)));
        select.value = selected;
      };
      if (R.interactive) {
        select = h('select', { class: 'native' });
        rebuild();
        select.addEventListener('change', () => { selected = +select.value; span.textContent = list[selected] || ''; emit(el, 'cc-select', { position: selected, item: list[selected] }); });
        el.appendChild(select);
      }
      el.cc = {
        getSelected: () => list[selected], getPosition: () => selected,
        setItems: arr => { list = arr.map(String); selected = 0; span.textContent = list[0] || ''; rebuild(); },
        setSelection: i => { selected = i; span.textContent = list[i] || ''; if (select) select.value = i; emit(el, 'cc-select', { position: i, item: list[i] }); }
      };
      return { el };
    }
  });

  function listPlaceholder(R, node, kind) {
    const items = entriesOf(R, node);
    const el = h('div', { class: 'w-list ' + kind });
    const render = arr => {
      el.innerHTML = '';
      arr.forEach((it, i) => {
        const row = h('div', { class: 'w-list-row' }, typeof it === 'object' ? [h('div', { class: 't1' }, it.title), h('div', { class: 't2' }, it.subtitle || '')] : it);
        row.dataset.pos = i;
        el.appendChild(row);
      });
    };
    if (items) render(items);
    else if (R.design) {
      const n = kind === 'grid' ? 12 : 10;
      render(Array.from({ length: n }, (_, i) => kind === 'grid' ? `Item ${i}` : { title: `Item ${i}`, subtitle: 'Sub Item ' + i }));
    }
    el.cc = {
      setItems: arr => render(arr.map(String)),
      onItemClick: fn => el.addEventListener('click', e => { const r = e.target.closest('.w-list-row'); if (r) fn(+r.dataset.pos, r.textContent); })
    };
    return { el };
  }
  def('ListView', { render: (R, n) => listPlaceholder(R, n, 'list') });
  def('GridView', { render: (R, n) => listPlaceholder(R, n, 'grid') });
  def('RecyclerView', { render: (R, n) => listPlaceholder(R, n, (A(n, 'layoutManager') || APP(n, 'layoutManager') || '').includes('Grid') ? 'grid' : 'list') });
  def('ViewPager2,ViewPager', { render: () => ({ el: h('div', { class: 'w-pager' }, h('span', { class: 'w-placeholder-label' }, 'ViewPager2')) }) });
  def('FragmentContainerView,fragment', { render: (R, n) => ({ el: h('div', { class: 'w-pager' }, h('span', { class: 'w-placeholder-label' }, (A(n, 'name') || 'Fragment').split('.').pop())) }) });

  def('SearchView,SearchBar', {
    render(R, node) {
      const el = h('div', { class: 'w-search' });
      el.appendChild(h('span', { html: iconSvg(SYS_ICONS.search, 'currentColor', 22) }));
      const hint = RD().resolveText(R, APP(node, 'queryHint') || A(node, 'queryHint') || A(node, 'hint')) || 'Search';
      if (R.interactive) {
        const inp = h('input', { type: 'search', placeholder: hint });
        inp.addEventListener('input', () => emit(el, 'cc-text', inp.value));
        inp.addEventListener('keydown', e => { if (e.key === 'Enter') emit(el, 'cc-submit', inp.value); });
        el.appendChild(inp);
        el.cc = { getText: () => inp.value, setText: v => { inp.value = v; } };
      } else el.appendChild(h('span', { class: 'hint' }, hint));
      return { el };
    }
  });

  // ---- Data i czas ----
  function calendar(R, node, header) {
    const el = h('div', { class: 'w-calendar' + (header ? ' with-header' : '') });
    let sel = new Date();
    let view = new Date(sel.getFullYear(), sel.getMonth(), 1);
    const loc = CC.i18n.lang === 'pl' ? 'pl-PL' : 'en-US';
    const paint = () => {
      el.innerHTML = '';
      if (header) {
        el.appendChild(h('div', { class: 'cal-header' }, h('div', { class: 'y' }, String(sel.getFullYear())), h('div', { class: 'd' }, sel.toLocaleDateString(loc, { weekday: 'short', month: 'short', day: 'numeric' }))));
      }
      const nav = h('div', { class: 'cal-nav' },
        h('span', { class: 'cal-title' }, view.toLocaleDateString(loc, { month: 'long', year: 'numeric' })),
        h('span', { class: 'cal-btns' }, h('span', { class: 'cal-prev', role: 'button' }, '‹'), h('span', { class: 'cal-next', role: 'button' }, '›')));
      el.appendChild(nav);
      const grid = h('div', { class: 'cal-grid' });
      const dn = loc === 'pl-PL' ? ['P', 'W', 'Ś', 'C', 'P', 'S', 'N'] : ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
      dn.forEach(d => grid.appendChild(h('span', { class: 'dn' }, d)));
      const first = view.getDay();
      const offset = loc === 'pl-PL' ? (first + 6) % 7 : first;
      for (let i = 0; i < offset; i++) grid.appendChild(h('span'));
      const days = new Date(view.getFullYear(), view.getMonth() + 1, 0).getDate();
      for (let d = 1; d <= days; d++) {
        const isSel = d === sel.getDate() && view.getMonth() === sel.getMonth() && view.getFullYear() === sel.getFullYear();
        const c = h('span', { class: 'day' + (isSel ? ' sel' : '') }, String(d));
        c.dataset.d = d;
        grid.appendChild(c);
      }
      el.appendChild(grid);
    };
    paint();
    if (R.interactive) {
      el.addEventListener('click', e => {
        if (e.target.closest('.cal-prev')) { view = new Date(view.getFullYear(), view.getMonth() - 1, 1); paint(); }
        else if (e.target.closest('.cal-next')) { view = new Date(view.getFullYear(), view.getMonth() + 1, 1); paint(); }
        else if (e.target.closest('.day')) {
          sel = new Date(view.getFullYear(), view.getMonth(), +e.target.dataset.d);
          paint();
          emit(el, 'cc-date', { year: sel.getFullYear(), month: sel.getMonth(), day: sel.getDate() });
        }
      });
    }
    el.cc = { getDate: () => sel };
    return { el };
  }
  def('CalendarView', { render: (R, n) => calendar(R, n, false) });
  def('DatePicker', { render: (R, n) => calendar(R, n, A(n, 'datePickerMode') !== 'spinner') });

  def('TimePicker', {
    render(R, node) {
      const now = new Date();
      let hh = now.getHours(), mm = now.getMinutes();
      const el = h('div', { class: 'w-timepicker' });
      const head = h('div', { class: 'tp-head' });
      const dial = h('div', { class: 'tp-dial' });
      const paint = () => {
        head.textContent = String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0');
        dial.innerHTML = '';
        for (let i = 0; i < 12; i++) {
          const ang = (i / 12) * Math.PI * 2 - Math.PI / 2;
          const n = i === 0 ? 12 : i;
          const s = h('span', { class: 'tp-num' + ((hh % 12 || 12) === n ? ' sel' : '') }, String(n));
          s.style.left = (50 + Math.cos(ang) * 40) + '%';
          s.style.top = (50 + Math.sin(ang) * 40) + '%';
          s.dataset.h = n;
          dial.appendChild(s);
        }
        const hand = h('span', { class: 'tp-hand' });
        hand.style.transform = `rotate(${((hh % 12) / 12) * 360}deg)`;
        dial.appendChild(hand);
      };
      paint();
      el.appendChild(head);
      el.appendChild(dial);
      if (R.interactive) dial.addEventListener('click', e => { const n = e.target.dataset.h; if (n) { hh = (+n % 12) + (hh >= 12 ? 12 : 0); paint(); emit(el, 'cc-time', { hour: hh, minute: mm }); } });
      el.cc = { getHour: () => hh, getMinute: () => mm };
      return { el };
    }
  });

  def('NumberPicker', {
    render(R, node) {
      let v = 0, min = 0, max = 9;
      const el = h('div', { class: 'w-numberpicker' });
      const paint = () => { el.innerHTML = ''; [v - 1, v, v + 1].forEach((n, i) => el.appendChild(h('span', { class: i === 1 ? 'cur' : '' }, n < min || n > max ? '' : String(n)))); };
      paint();
      if (R.interactive) el.addEventListener('wheel', e => { e.preventDefault(); v = Math.max(min, Math.min(max, v + (e.deltaY > 0 ? 1 : -1))); paint(); emit(el, 'cc-progress', { progress: v, user: true }); });
      if (R.interactive) el.addEventListener('click', e => { const r = el.getBoundingClientRect(); v = Math.max(min, Math.min(max, v + (e.clientY < r.top + r.height / 2 ? -1 : 1))); paint(); emit(el, 'cc-progress', { progress: v, user: true }); });
      el.cc = { getProgress: () => v, setProgress: n => { v = +n; paint(); }, setMin: n => { min = +n; paint(); }, setMax: n => { max = +n; paint(); } };
      return { el };
    }
  });

  // ---- Układy / kontenery ----
  const containerDef = cls => ({ container: true, render: () => ({ el: h('div', { class: cls }) }) });
  def('LinearLayout,LinearLayoutCompat,TableLayout,TableRow,FrameLayout,RelativeLayout,GridLayout,CoordinatorLayout,DrawerLayout,MotionLayout,FlexboxLayout', containerDef('w-layout'));
  def('ConstraintLayout', containerDef('w-layout'));
  def('ScrollView,NestedScrollView', containerDef('w-scroll'));
  def('HorizontalScrollView', containerDef('w-scroll w-hscroll'));

  def('CardView,MaterialCardView', {
    container: true,
    render(R, node) {
      const el = h('div', { class: 'w-card' });
      const r = RD().dp(R, APP(node, 'cardCornerRadius'));
      if (r != null) el.style.borderRadius = r + 'px';
      const bg = RD().resolveColor(R, APP(node, 'cardBackgroundColor'));
      if (bg) el.style.background = bg;
      const e = RD().dp(R, APP(node, 'cardElevation'));
      if (e) el.style.boxShadow = `0 ${e / 2}px ${e * 1.5}px rgba(0,0,0,.25)`;
      const sc = RD().resolveColor(R, APP(node, 'strokeColor'));
      if (sc) el.style.borderColor = sc;
      const sw = RD().dp(R, APP(node, 'strokeWidth'));
      if (sw != null) el.style.borderWidth = sw + 'px';
      return { el };
    }
  });

  def('AppBarLayout', containerDef('w-appbar'));

  def('Toolbar,MaterialToolbar', {
    container: true,
    render(R, node) {
      const el = h('div', { class: 'w-toolbar' });
      if (APP(node, 'navigationIcon')) el.appendChild(h('span', { class: 'tb-nav', html: iconSvg(SYS_ICONS[sysIconFor(APP(node, 'navigationIcon')) || 'menu'], 'currentColor', 24) }));
      const title = RD().resolveText(R, APP(node, 'title') || A(node, 'title') || '');
      const span = h('span', { class: 'tb-title' }, title);
      el.appendChild(span);
      const tc = RD().resolveColor(R, APP(node, 'titleTextColor'));
      if (tc) span.style.color = tc;
      textCtl(el, span);
      el.cc.setTitle = v => { span.textContent = v; };
      return { el, kind: 'linear-h' };
    }
  });

  def('TabLayout', {
    container: true,
    render(R, node) {
      const el = h('div', { class: 'w-tabs' });
      if (!node.children.length && R.design) ['Tab 1', 'Tab 2', 'Tab 3'].forEach((t, i) => el.appendChild(h('div', { class: 'v v-TabItem w-tab' + (i === 0 ? ' sel' : '') }, t)));
      return {
        el, kind: 'tabs',
        after(e) {
          const tabs = [...e.querySelectorAll(':scope > .w-tab')];
          if (tabs.length && !tabs.some(t => t.classList.contains('sel'))) tabs[0].classList.add('sel');
          if (R.interactive) e.addEventListener('click', ev => {
            const t = ev.target.closest('.w-tab'); if (!t) return;
            tabs.forEach(x => x.classList.toggle('sel', x === t));
            emit(e, 'cc-tab', { position: tabs.indexOf(t), text: t.textContent });
          });
        }
      };
    }
  });
  def('TabItem', { render: (R, n) => ({ el: h('div', { class: 'w-tab' }, txt(R, n, 'text') || 'Tab') }) });

  function menuItems(R, ref) {
    const name = (ref || '').replace('@menu/', '');
    const path = Object.keys(CC.project.files).find(p => p.endsWith(`/res/menu/${name}.xml`));
    if (!path) return null;
    const doc = new DOMParser().parseFromString(CC.project.files[path], 'application/xml');
    return [...doc.querySelectorAll('item')].map(i => ({ id: (i.getAttribute('android:id') || '').replace(/^@\+?id\//, ''), title: RD().resolveText(R, i.getAttribute('android:title') || ''), icon: i.getAttribute('android:icon') }));
  }

  def('BottomNavigationView,NavigationBarView', {
    render(R, node) {
      const el = h('div', { class: 'w-bottomnav' });
      const items = menuItems(R, APP(node, 'menu')) || [{ title: 'Home', icon: 'home' }, { title: 'Search', icon: 'search' }, { title: 'Profile', icon: 'person' }];
      items.forEach((it, i) => {
        const ic = sysIconFor(it.icon) || (['home', 'search', 'person', 'settings', 'favorite'][i] || 'star');
        const b = h('div', { class: 'bn-item' + (i === 0 ? ' sel' : '') }, h('span', { class: 'bn-ic', html: iconSvg(SYS_ICONS[ic] || SYS_ICONS.star, 'currentColor', 24) }), h('span', { class: 'bn-t' }, it.title));
        b.dataset.id = it.id || '';
        el.appendChild(b);
      });
      if (R.interactive) el.addEventListener('click', e => {
        const b = e.target.closest('.bn-item'); if (!b) return;
        el.querySelectorAll('.bn-item').forEach(x => x.classList.toggle('sel', x === b));
        emit(el, 'cc-nav', { id: b.dataset.id, title: b.textContent });
      });
      return { el };
    }
  });

  def('View', {
    render(R, node) {
      const el = h('div', { class: 'w-view' });
      if (/listDivider/.test(A(node, 'background') || '')) el.style.background = R.colors.outlineVariant;
      return { el };
    }
  });
  def('MaterialDivider', { render: (R) => ({ el: h('div', { class: 'w-divider' }) }) });
  def('Space', { render: () => ({ el: h('div', { class: 'w-space' }) }) });
  def('Guideline,Barrier,Group,Flow,Placeholder', { render: () => ({ el: h('div', { class: 'w-helper' }) }) });

  // Nieznany widok (np. własna klasa) – ramka z nazwą; dzieci układane jak w FrameLayout.
  const unknown = {
    container: true,
    render(R, node) {
      const el = h('div', { class: 'w-unknown' });
      if (!node.children.length) el.appendChild(h('span', { class: 'w-placeholder-label' }, CC.layoutXml.shortTag(node.tag)));
      return { el };
    }
  };

  CC.views = {
    defs,
    SYS_ICONS,
    iconSvg,
    sysIconFor,
    drawableSvg,
    drawableUrl,
    get(shortTag) {
      const d = defs[shortTag];
      if (d) return d;
      return unknown;
    },
    isContainer(tag) { const d = defs[CC.layoutXml.shortTag(tag)]; return !!(d && d.container); }
  };
})();
