/*
 * widgets/renderer.js – zamienia drzewo layoutu XML na elementy DOM.
 * Używany przez edytor wizualny (tryb projektowy) oraz emulator (tryb interaktywny).
 * Obsługuje: wymiary dp/sp, zasoby @string/@color/@dimen/?attr, motyw Material 3 (jasny/ciemny),
 * układy LinearLayout, FrameLayout, ConstraintLayout (z łańcuchami), RelativeLayout, GridLayout, TableLayout.
 */
(function () {
  'use strict';
  const CC = window.CC;
  const { h } = CC.util;

  /* ---------- Paleta Material 3 (baseline) ---------- */
  const M3 = {
    light: {
      primary: '#6750A4', onPrimary: '#FFFFFF', primaryContainer: '#EADDFF', onPrimaryContainer: '#21005D',
      secondary: '#625B71', secondaryContainer: '#E8DEF8', onSecondaryContainer: '#1D192B',
      tertiary: '#7D5260', surface: '#FEF7FF', onSurface: '#1D1B20', onSurfaceVariant: '#49454F',
      surfaceContainer: '#F3EDF7', surfaceContainerLow: '#F7F2FA', surfaceContainerHigh: '#ECE6F0', surfaceContainerHighest: '#E6E0E9',
      outline: '#79747E', outlineVariant: '#CAC4D0', error: '#B3261E', background: '#FEF7FF', inverseSurface: '#322F35', inverseOnSurface: '#F5EFF7'
    },
    dark: {
      primary: '#D0BCFF', onPrimary: '#381E72', primaryContainer: '#4F378B', onPrimaryContainer: '#EADDFF',
      secondary: '#CCC2DC', secondaryContainer: '#4A4458', onSecondaryContainer: '#E8DEF8',
      tertiary: '#EFB8C8', surface: '#141218', onSurface: '#E6E0E9', onSurfaceVariant: '#CAC4D0',
      surfaceContainer: '#211F26', surfaceContainerLow: '#1D1B20', surfaceContainerHigh: '#2B2930', surfaceContainerHighest: '#36343B',
      outline: '#938F99', outlineVariant: '#49454F', error: '#F2B8B5', background: '#141218', inverseSurface: '#E6E0E9', inverseOnSurface: '#322F35'
    }
  };

  const ANDROID_COLORS = {
    white: '#FFFFFF', black: '#000000', transparent: 'transparent', darker_gray: '#AAAAAA',
    holo_blue_light: '#33B5E5', holo_blue_dark: '#0099CC', holo_blue_bright: '#00DDFF',
    holo_green_light: '#99CC00', holo_green_dark: '#669900', holo_red_light: '#FF4444', holo_red_dark: '#CC0000',
    holo_orange_light: '#FFBB33', holo_orange_dark: '#FF8800', holo_purple: '#AA66CC',
    system_accent1_500: '#6750A4', background_light: '#FFFFFF', background_dark: '#000000'
  };

  const ANDROID_STRINGS = { ok: 'OK', cancel: 'Cancel', yes: 'Yes', no: 'No', untitled: '<Untitled>', copy: 'Copy', paste: 'Paste' };

  const TEXT_APPEARANCE = {
    DisplayLarge: [57, 400], DisplayMedium: [45, 400], DisplaySmall: [36, 400],
    HeadlineLarge: [32, 400], HeadlineMedium: [28, 400], HeadlineSmall: [24, 400],
    TitleLarge: [22, 400], TitleMedium: [16, 500], TitleSmall: [14, 500],
    BodyLarge: [16, 400], BodyMedium: [14, 400], BodySmall: [12, 400],
    LabelLarge: [14, 500], LabelMedium: [12, 500], LabelSmall: [11, 500],
    Large: [22, 400], Medium: [18, 400], Small: [14, 400], Headline: [24, 400], Title: [20, 500], Body1: [14, 400], Body2: [14, 500], Caption: [12, 400], Display1: [34, 400]
  };

  /* ---------- Kontekst renderowania ---------- */

  function themeInfo(night) {
    const files = CC.project.files;
    const path = Object.keys(files).find(p => /res\/values\/themes\.xml$/.test(p));
    const txt = path ? files[path] : '';
    const nightPath = Object.keys(files).find(p => /res\/values-night\/themes\.xml$/.test(p));
    const nightTxt = night && nightPath ? files[nightPath] : '';
    const overrides = {};
    const grab = t => {
      const re = /<item\s+name="(?:android:)?(\w+)"\s*>([^<]*)<\/item>/g;
      let m;
      while ((m = re.exec(t))) overrides[m[1]] = m[2].trim();
    };
    grab(txt);
    grab(nightTxt);
    const parent = (/parent="([^"]+)"/.exec(txt) || [])[1] || '';
    const noActionBar = /NoActionBar/.test(txt) || /NoActionBar/.test(parent);
    return { overrides, noActionBar, forceDark: /\.Dark\b|Material3\.Dark/.test(parent) };
  }

  /**
   * Tworzy kontekst renderowania.
   * opts: { night, locale, interactive, design (bool), runtime }
   */
  function createContext(opts) {
    opts = opts || {};
    const th = themeInfo(!!opts.night);
    const night = !!opts.night || th.forceDark;
    const values = CC.project.values(opts.locale, night);
    const colors = Object.assign({}, night ? M3.dark : M3.light);
    const R = {
      opts, values, night, colors, theme: th,
      interactive: !!opts.interactive,
      design: !opts.interactive,
      depth: 0,
      includeStack: []
    };
    // Kolory z motywu projektu (np. <item name="colorPrimary">@color/x</item>)
    for (const [k, v] of Object.entries(th.overrides)) {
      if (k in colors) { const c = resolveColor(R, v); if (c) colors[k] = c; }
    }
    return R;
  }

  /* ---------- Rozwiązywanie zasobów ---------- */

  function resolveRef(R, v, depth = 0) {
    if (v == null) return v;
    v = String(v);
    if (depth > 8) return v;
    let m = /^@(?:\+)?(?:(android):)?(\w+)\/(\w+)$/.exec(v);
    if (m) {
      const [, ns, type, name] = m;
      if (ns === 'android') {
        if (type === 'string') return ANDROID_STRINGS[name] ?? name;
        if (type === 'color') return ANDROID_COLORS[name] ?? '#888888';
        return v;
      }
      const table = R.values[type === 'array' ? 'array' : type];
      if (table && name in table) {
        const val = table[name];
        return typeof val === 'string' && val.startsWith('@') ? resolveRef(R, val, depth + 1) : val;
      }
      return type === 'string' ? `@string/${name}` : v;
    }
    return v;
  }

  function resolveText(R, v) {
    if (v == null) return '';
    const r = resolveRef(R, v);
    return typeof r === 'string' ? r : String(r);
  }

  /** Zwraca kolor CSS albo null. */
  function resolveColor(R, v) {
    if (!v) return null;
    v = String(v).trim();
    const attr = /^\?(?:android:)?(?:attr\/)?(\w+)$/.exec(v);
    if (attr) {
      const a = attr[1];
      const map = {
        colorPrimary: 'primary', colorOnPrimary: 'onPrimary', colorPrimaryContainer: 'primaryContainer',
        colorSecondary: 'secondary', colorSecondaryContainer: 'secondaryContainer', colorTertiary: 'tertiary',
        colorSurface: 'surface', colorOnSurface: 'onSurface', colorOnSurfaceVariant: 'onSurfaceVariant',
        colorSurfaceContainer: 'surfaceContainer', colorOutline: 'outline', colorOutlineVariant: 'outlineVariant',
        colorError: 'error', colorAccent: 'primary', textColorPrimary: 'onSurface', textColorSecondary: 'onSurfaceVariant',
        colorBackground: 'background', windowBackground: 'background', listDivider: 'outlineVariant', colorControlNormal: 'onSurfaceVariant'
      };
      return R.colors[map[a]] || null;
    }
    if (v.startsWith('@')) {
      const r = resolveRef(R, v);
      if (r === v) return v.includes('drawable') ? null : null;
      return resolveColor(R, r);
    }
    if (v[0] === '#') {
      const hex = v.slice(1);
      if (hex.length === 3) return '#' + hex;
      if (hex.length === 6) return '#' + hex;
      if (hex.length === 4) {
        const a = parseInt(hex[0] + hex[0], 16) / 255;
        return `rgba(${parseInt(hex[1] + hex[1], 16)},${parseInt(hex[2] + hex[2], 16)},${parseInt(hex[3] + hex[3], 16)},${a.toFixed(3)})`;
      }
      if (hex.length === 8) {
        const a = parseInt(hex.slice(0, 2), 16) / 255;
        return `rgba(${parseInt(hex.slice(2, 4), 16)},${parseInt(hex.slice(4, 6), 16)},${parseInt(hex.slice(6, 8), 16)},${a.toFixed(3)})`;
      }
    }
    if (/^[a-z]+$/i.test(v)) return v; // nazwy CSS (przydatne przy Color.RED w symulacji)
    return null;
  }

  /** Wymiar w dp → px CSS (1dp = 1px w podglądzie, skala urządzenia robiona transformacją). */
  function dp(R, v, def = null) {
    if (v == null || v === '') return def;
    v = String(v).trim();
    if (v.startsWith('@dimen/')) return dp(R, resolveRef(R, v), def);
    if (v === '?attr/actionBarSize' || v === '?android:attr/actionBarSize') return 56;
    if (v === '?attr/listPreferredItemHeight') return 64;
    const m = /^(-?[\d.]+)\s*(dp|dip|sp|px|pt|mm|in)?$/.exec(v);
    if (!m) return def;
    const n = parseFloat(m[1]);
    switch (m[2]) {
      case 'px': return n / 2.625;
      case 'pt': return n * 160 / 72;
      case 'mm': return n * 160 / 25.4;
      case 'in': return n * 160;
      default: return n;
    }
  }

  const A = (node, name) => node.attrs['android:' + name];
  const APP = (node, name) => node.attrs['app:' + name];

  /** Atrybut z możliwą wartością tools:* tylko w trybie projektowym. */
  function attr(R, node, name) {
    if (R.design && node.attrs['tools:' + name] != null) return node.attrs['tools:' + name];
    return node.attrs['android:' + name];
  }

  function dimAttr(node, names) {
    for (const n of names) if (node.attrs[n] != null) return node.attrs[n];
    return null;
  }

  function margins(R, node) {
    const all = dp(R, A(node, 'layout_margin'));
    const hz = dp(R, A(node, 'layout_marginHorizontal'));
    const vt = dp(R, A(node, 'layout_marginVertical'));
    const pick = (names, fb) => { const v = dp(R, dimAttr(node, names.map(n => 'android:' + n))); return v ?? fb ?? 0; };
    return {
      l: pick(['layout_marginStart', 'layout_marginLeft'], hz ?? all),
      r: pick(['layout_marginEnd', 'layout_marginRight'], hz ?? all),
      t: pick(['layout_marginTop'], vt ?? all),
      b: pick(['layout_marginBottom'], vt ?? all)
    };
  }

  function paddings(R, node) {
    const all = dp(R, A(node, 'padding'));
    const hz = dp(R, A(node, 'paddingHorizontal'));
    const vt = dp(R, A(node, 'paddingVertical'));
    const pick = (names, fb) => { const v = dp(R, dimAttr(node, names.map(n => 'android:' + n))); return v ?? fb; };
    return {
      l: pick(['paddingStart', 'paddingLeft'], hz ?? all),
      r: pick(['paddingEnd', 'paddingRight'], hz ?? all),
      t: pick(['paddingTop'], vt ?? all),
      b: pick(['paddingBottom'], vt ?? all)
    };
  }

  function gravityFlags(g) {
    const parts = String(g || '').split('|').map(s => s.trim());
    const f = { h: null, v: null };
    for (const p of parts) {
      if (p === 'center') { f.h = f.h || 'center'; f.v = f.v || 'center'; }
      else if (p === 'center_horizontal') f.h = 'center';
      else if (p === 'center_vertical') f.v = 'center';
      else if (p === 'start' || p === 'left') f.h = 'start';
      else if (p === 'end' || p === 'right') f.h = 'end';
      else if (p === 'top') f.v = 'start';
      else if (p === 'bottom') f.v = 'end';
      else if (p === 'fill_horizontal') f.h = 'stretch';
      else if (p === 'fill_vertical') f.v = 'stretch';
      else if (p === 'fill') { f.h = 'stretch'; f.v = 'stretch'; }
    }
    return f;
  }
  const flexAlign = v => ({ start: 'flex-start', end: 'flex-end', center: 'center', stretch: 'stretch' }[v] || null);

  /* ---------- Tekst ---------- */

  function applyText(R, el, node, def) {
    def = def || {};
    const ta = attr(R, node, 'textAppearance') || node.attrs['style'] || '';
    let size = def.size ?? 14, weight = def.weight ?? 400;
    const tm = /TextAppearance\.[\w.]*?\.?(Display\w+|Headline\w+|Title\w+|Body\w+|Label\w+|Large|Medium|Small|Headline|Title|Body1|Body2|Caption|Display1)\b/.exec(ta);
    if (tm && TEXT_APPEARANCE[tm[1]]) [size, weight] = TEXT_APPEARANCE[tm[1]];
    const ts = dp(R, attr(R, node, 'textSize'));
    if (ts) size = ts;
    el.style.fontSize = size + 'px';
    el.style.lineHeight = Math.round(size * 1.35) + 'px';
    const st = attr(R, node, 'textStyle') || '';
    el.style.fontWeight = /bold/.test(st) ? 700 : weight;
    if (/italic/.test(st)) el.style.fontStyle = 'italic';
    const ff = attr(R, node, 'fontFamily') || attr(R, node, 'typeface') || '';
    if (/mono/.test(ff)) el.style.fontFamily = 'ui-monospace, "Roboto Mono", monospace';
    else if (/serif/.test(ff) && !/sans/.test(ff)) el.style.fontFamily = 'Georgia, "Noto Serif", serif';
    else if (/medium/.test(ff)) el.style.fontWeight = 500;
    const color = resolveColor(R, attr(R, node, 'textColor')) || def.color;
    if (color) el.style.color = color;
    if (attr(R, node, 'textAllCaps') === 'true') el.style.textTransform = 'uppercase';
    const align = attr(R, node, 'textAlignment');
    if (align === 'center') el.style.textAlign = 'center';
    else if (align === 'textEnd' || align === 'viewEnd') el.style.textAlign = 'right';
    const ml = attr(R, node, 'maxLines') || (attr(R, node, 'singleLine') === 'true' ? '1' : null);
    if (ml) {
      el.style.display = '-webkit-box';
      el.style.webkitLineClamp = ml;
      el.style.webkitBoxOrient = 'vertical';
      el.style.overflow = 'hidden';
    }
    const ls = attr(R, node, 'letterSpacing');
    if (ls) el.style.letterSpacing = parseFloat(ls) + 'em';
    return { size, color };
  }

  /** Grawitacja zawartości (np. tekst wycentrowany w przycisku). */
  function applyContentGravity(R, el, node, defH, defV) {
    const g = gravityFlags(attr(R, node, 'gravity'));
    const hz = g.h || defH;
    const vt = g.v || defV;
    el.style.justifyContent = flexAlign(hz) || 'flex-start';
    el.style.alignItems = flexAlign(vt) || 'flex-start';
    if (hz === 'center') el.style.textAlign = 'center';
    else if (hz === 'end') el.style.textAlign = 'right';
  }

  /* ---------- Wspólne atrybuty widoku ---------- */

  function applyCommon(R, node, el, info) {
    const p = paddings(R, node);
    if (p.l != null) el.style.paddingLeft = p.l + 'px';
    if (p.r != null) el.style.paddingRight = p.r + 'px';
    if (p.t != null) el.style.paddingTop = p.t + 'px';
    if (p.b != null) el.style.paddingBottom = p.b + 'px';

    const bg = attr(R, node, 'background');
    if (bg) {
      const c = resolveColor(R, bg);
      if (c) { el.style.background = c; el.classList.add('has-bg'); }
      else if (/selectableItemBackground/.test(bg)) { /* przezroczyste */ }
      else if (/@drawable|@mipmap/.test(bg)) {
        const svg = CC.views && CC.views.drawableSvg(R, bg);
        if (svg) { el.style.backgroundImage = `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")`; el.style.backgroundSize = '100% 100%'; }
        else el.style.background = 'repeating-linear-gradient(45deg,#c8c8c8 0 6px,#d8d8d8 6px 12px)';
      }
    }
    const tint = resolveColor(R, attr(R, node, 'backgroundTint') || APP(node, 'backgroundTint'));
    if (tint) el.style.setProperty('--tint', tint);

    const alpha = attr(R, node, 'alpha');
    if (alpha != null) el.style.opacity = alpha;
    const rot = attr(R, node, 'rotation');
    if (rot) el.style.transform = `rotate(${parseFloat(rot)}deg)`;
    const elev = dp(R, attr(R, node, 'elevation'));
    if (elev) el.style.boxShadow = `0 ${elev / 2}px ${elev * 1.5}px rgba(0,0,0,.28)`;
    const minW = dp(R, attr(R, node, 'minWidth'));
    if (minW) el.style.minWidth = minW + 'px';
    const minH = dp(R, attr(R, node, 'minHeight'));
    if (minH) el.style.minHeight = minH + 'px';
    if (attr(R, node, 'enabled') === 'false') el.classList.add('disabled');

    const vis = attr(R, node, 'visibility');
    if (vis === 'gone') el.classList.add('gone');
    else if (vis === 'invisible') el.classList.add('invisible');
  }

  /* ---------- Rodzaje układów ---------- */

  function layoutKind(node) {
    const t = CC.layoutXml.shortTag(node.tag);
    switch (t) {
      case 'LinearLayout': case 'RadioGroup': case 'NumberPicker':
        return (A(node, 'orientation') === 'vertical' || (t === 'RadioGroup' && A(node, 'orientation') !== 'horizontal')) ? 'linear-v' : 'linear-h';
      case 'TableLayout': case 'AppBarLayout': case 'TextInputLayout': return 'linear-v';
      case 'TableRow': return 'linear-h';
      case 'ConstraintLayout': case 'MotionLayout': return 'constraint';
      case 'RelativeLayout': return 'relative';
      case 'GridLayout': return 'grid';
      case 'ChipGroup': case 'FlexboxLayout': return 'wrap';
      case 'ScrollView': case 'NestedScrollView': return 'scroll-v';
      case 'HorizontalScrollView': return 'scroll-h';
      case 'TabLayout': return 'tabs';
      default: return 'frame';
    }
  }

  /** Ustawia rozmiar i położenie dziecka zależnie od układu rodzica. */
  function applyChildLayout(R, node, el, parentKind, parentNode) {
    const wAttr = A(node, 'layout_width') || 'wrap_content';
    const hAttr = A(node, 'layout_height') || 'wrap_content';
    const m = margins(R, node);
    el.style.marginLeft = m.l + 'px';
    el.style.marginRight = m.r + 'px';
    el.style.marginTop = m.t + 'px';
    el.style.marginBottom = m.b + 'px';
    const wpx = dp(R, wAttr), hpx = dp(R, hAttr);
    const isMatchW = wAttr === 'match_parent' || wAttr === 'fill_parent';
    const isMatchH = hAttr === 'match_parent' || hAttr === 'fill_parent';
    const lg = gravityFlags(A(node, 'layout_gravity'));
    const weight = parseFloat(A(node, 'layout_weight') || '0');
    el.style.flexShrink = '0';

    const fixedW = () => { if (wpx != null && !isNaN(wpx) && wpx > 0) el.style.width = wpx + 'px'; };
    const fixedH = () => { if (hpx != null && !isNaN(hpx) && hpx > 0) el.style.height = hpx + 'px'; };

    switch (parentKind) {
      case 'linear-v': {
        const pg = gravityFlags(A(parentNode, 'gravity'));
        if (isMatchW) el.style.alignSelf = 'stretch';
        else { fixedW(); el.style.alignSelf = flexAlign(lg.h) || flexAlign(pg.h) || 'flex-start'; }
        if (weight > 0) { el.style.flexGrow = weight; el.style.flexBasis = (hpx === 0 ? 0 : 'auto'); el.style.minHeight = '0'; el.style.flexShrink = '1'; if (hpx) fixedH(); }
        else if (isMatchH) { el.style.flexGrow = 1; el.style.flexShrink = '1'; el.style.minHeight = '0'; }
        else fixedH();
        break;
      }
      case 'linear-h': case 'tabs': {
        const pg = gravityFlags(A(parentNode, 'gravity'));
        if (isMatchH) el.style.alignSelf = 'stretch';
        else { fixedH(); el.style.alignSelf = flexAlign(lg.v) || flexAlign(pg.v) || 'flex-start'; }
        if (weight > 0) { el.style.flexGrow = weight; el.style.flexBasis = (wpx === 0 ? 0 : 'auto'); el.style.minWidth = '0'; el.style.flexShrink = '1'; if (wpx) fixedW(); }
        else if (isMatchW) { el.style.flexGrow = 1; el.style.flexShrink = '1'; el.style.minWidth = '0'; }
        else fixedW();
        break;
      }
      case 'wrap':
        if (isMatchW) el.style.width = '100%'; else fixedW();
        fixedH();
        break;
      case 'grid': {
        const cs = A(node, 'layout_columnSpan'); if (cs) el.style.gridColumn = `span ${cs}`;
        const rs = A(node, 'layout_rowSpan'); if (rs) el.style.gridRow = `span ${rs}`;
        if (isMatchW || A(node, 'layout_columnWeight')) el.style.justifySelf = 'stretch'; else { fixedW(); el.style.justifySelf = flexAlign(lg.h) || 'start'; }
        if (isMatchH) el.style.alignSelf = 'stretch'; else { fixedH(); el.style.alignSelf = flexAlign(lg.v) || 'start'; }
        break;
      }
      case 'constraint': case 'relative':
        el.style.position = 'absolute';
        if (wpx && wpx > 0) el.style.width = wpx + 'px';
        if (hpx && hpx > 0) el.style.height = hpx + 'px';
        el.dataset.cw = isMatchW ? 'match' : (wpx === 0 ? 'zero' : (wpx ? 'fixed' : 'wrap'));
        el.dataset.ch = isMatchH ? 'match' : (hpx === 0 ? 'zero' : (hpx ? 'fixed' : 'wrap'));
        break;
      case 'scroll-v':
        if (isMatchW) el.style.alignSelf = 'stretch'; else { fixedW(); el.style.alignSelf = 'flex-start'; }
        if (!isMatchH) fixedH(); else el.style.minHeight = '100%';
        break;
      case 'scroll-h':
        if (!isMatchW) fixedW(); else el.style.minWidth = '100%';
        if (isMatchH) el.style.height = '100%'; else fixedH();
        break;
      default: { // frame: siatka z jedną komórką – dzieci nachodzą na siebie
        el.style.gridArea = '1 / 1';
        if (isMatchW) el.style.justifySelf = 'stretch';
        else { fixedW(); el.style.justifySelf = flexAlign(lg.h) || 'start'; }
        if (isMatchH) el.style.alignSelf = 'stretch';
        else { fixedH(); el.style.alignSelf = flexAlign(lg.v) || 'start'; }
      }
    }
    // Root lub widok bez rodzica układu
    if (!parentKind) {
      el.style.width = isMatchW ? '100%' : (wpx ? wpx + 'px' : 'auto');
      el.style.height = isMatchH ? '100%' : (hpx ? hpx + 'px' : 'auto');
    }
  }

  function applyContainerLayout(R, node, slot, kind) {
    slot.classList.add('lk-' + kind);
    const g = gravityFlags(A(node, 'gravity'));
    if (kind === 'linear-v') {
      slot.style.justifyContent = flexAlign(g.v) || 'flex-start';
    } else if (kind === 'linear-h') {
      slot.style.justifyContent = flexAlign(g.h) || 'flex-start';
    } else if (kind === 'grid') {
      const cols = parseInt(A(node, 'columnCount') || APP(node, 'columnCount') || '0', 10);
      if (cols > 0) slot.style.gridTemplateColumns = `repeat(${cols}, auto)`;
      else { slot.style.gridAutoFlow = 'column'; }
    } else if (kind === 'frame') {
      // dzieci rozkładane w jednej komórce siatki
    }
  }

  /* ---------- Renderowanie drzewa ---------- */

  function renderNode(R, node, parentNode, parentKind) {
    const t = CC.layoutXml.shortTag(node.tag);
    if (t === 'include') return renderInclude(R, node, parentNode, parentKind);
    if (t === 'merge' || t === 'requestFocus') {
      const el = h('div', { class: 'v v-merge' });
      return el;
    }
    const def = CC.views.get(t);
    const out = def.render(R, node) || {};
    const el = out.el || h('div');
    el.classList.add('v', 'v-' + t);
    el.dataset.uid = node.uid;
    const id = CC.layoutXml.idOf(node);
    if (id) el.dataset.id = id;
    el.ccNode = node;
    applyCommon(R, node, el, out);
    if (parentNode) applyChildLayout(R, node, el, parentKind, parentNode);
    else applyChildLayout(R, node, el, null, null);

    if (out.slot || def.container) {
      const slot = out.slot || el;
      const kind = out.kind || layoutKind(node);
      slot.classList.add('slot');
      el.ccSlot = slot;
      applyContainerLayout(R, node, slot, kind);
      R.depth++;
      for (const c of node.children) {
        if (def.childFilter && !def.childFilter(c)) continue;
        const ce = renderNode(R, c, node, kind);
        slot.appendChild(ce);
      }
      R.depth--;
      if (def.afterChildren) def.afterChildren(R, node, el, slot);
    }
    if (out.after) out.after(el);
    return el;
  }

  function renderInclude(R, node, parentNode, parentKind) {
    const layout = (node.attrs['layout'] || '').replace('@layout/', '');
    const text = CC.project.get(CC.project.layoutPath(layout));
    if (!text || R.includeStack.includes(layout)) {
      const el = h('div', { class: 'v v-unknown' }, `<include ${layout}>`);
      el.dataset.uid = node.uid;
      el.ccNode = node;
      if (parentNode) applyChildLayout(R, node, el, parentKind, parentNode);
      return el;
    }
    const parsed = CC.layoutXml.parse(text);
    if (!parsed.root) return h('div', { class: 'v v-unknown' }, 'include error');
    const inner = parsed.root;
    // Atrybuty layout_* z <include> nadpisują te z korzenia dołączanego layoutu.
    for (const [k, v] of Object.entries(node.attrs)) if (k.startsWith('android:layout_') || k === 'android:id' || k === 'android:visibility') inner.attrs[k] = v;
    R.includeStack.push(layout);
    const el = renderNode(R, inner, parentNode, parentKind);
    R.includeStack.pop();
    el.dataset.uid = node.uid; // zaznaczanie całego include w edytorze
    el.ccNode = node;
    el.classList.add('v-included');
    return el;
  }

  /* ---------- ConstraintLayout / RelativeLayout ---------- */

  const AX = {
    h: {
      start: [['layout_constraintStart_toStartOf', 's'], ['layout_constraintStart_toEndOf', 'e'], ['layout_constraintLeft_toLeftOf', 's'], ['layout_constraintLeft_toRightOf', 'e']],
      end: [['layout_constraintEnd_toEndOf', 'e'], ['layout_constraintEnd_toStartOf', 's'], ['layout_constraintRight_toRightOf', 'e'], ['layout_constraintRight_toLeftOf', 's']],
      bias: 'layout_constraintHorizontal_bias', chain: 'layout_constraintHorizontal_chainStyle', size: 'cw',
      mS: 'l', mE: 'r', pos: 'left', dim: 'width', offset: 'offsetWidth'
    },
    v: {
      start: [['layout_constraintTop_toTopOf', 's'], ['layout_constraintTop_toBottomOf', 'e'], ['layout_constraintBaseline_toBaselineOf', 's']],
      end: [['layout_constraintBottom_toBottomOf', 'e'], ['layout_constraintBottom_toTopOf', 's']],
      bias: 'layout_constraintVertical_bias', chain: 'layout_constraintVertical_chainStyle', size: 'ch',
      mS: 't', mE: 'b', pos: 'top', dim: 'height', offset: 'offsetHeight'
    }
  };

  /** Konwersja atrybutów RelativeLayout na ograniczenia w stylu ConstraintLayout. */
  function relativeToConstraints(node) {
    const a = k => node.attrs['android:' + k];
    const idr = v => v ? v.replace(/^@\+?id\//, '') : null;
    const c = {};
    const set = (k, v) => { c['app:' + k] = v; };
    if (a('layout_alignParentTop') === 'true') set('layout_constraintTop_toTopOf', 'parent');
    if (a('layout_alignParentBottom') === 'true') set('layout_constraintBottom_toBottomOf', 'parent');
    if (a('layout_alignParentStart') === 'true' || a('layout_alignParentLeft') === 'true') set('layout_constraintStart_toStartOf', 'parent');
    if (a('layout_alignParentEnd') === 'true' || a('layout_alignParentRight') === 'true') set('layout_constraintEnd_toEndOf', 'parent');
    if (a('layout_centerInParent') === 'true') { set('layout_constraintStart_toStartOf', 'parent'); set('layout_constraintEnd_toEndOf', 'parent'); set('layout_constraintTop_toTopOf', 'parent'); set('layout_constraintBottom_toBottomOf', 'parent'); }
    if (a('layout_centerHorizontal') === 'true') { set('layout_constraintStart_toStartOf', 'parent'); set('layout_constraintEnd_toEndOf', 'parent'); }
    if (a('layout_centerVertical') === 'true') { set('layout_constraintTop_toTopOf', 'parent'); set('layout_constraintBottom_toBottomOf', 'parent'); }
    if (a('layout_below')) set('layout_constraintTop_toBottomOf', idr(a('layout_below')));
    if (a('layout_above')) set('layout_constraintBottom_toTopOf', idr(a('layout_above')));
    if (a('layout_toEndOf') || a('layout_toRightOf')) set('layout_constraintStart_toEndOf', idr(a('layout_toEndOf') || a('layout_toRightOf')));
    if (a('layout_toStartOf') || a('layout_toLeftOf')) set('layout_constraintEnd_toStartOf', idr(a('layout_toStartOf') || a('layout_toLeftOf')));
    if (a('layout_alignTop')) set('layout_constraintTop_toTopOf', idr(a('layout_alignTop')));
    if (a('layout_alignBottom')) set('layout_constraintBottom_toBottomOf', idr(a('layout_alignBottom')));
    if (a('layout_alignStart') || a('layout_alignLeft')) set('layout_constraintStart_toStartOf', idr(a('layout_alignStart') || a('layout_alignLeft')));
    if (a('layout_alignEnd') || a('layout_alignRight')) set('layout_constraintEnd_toEndOf', idr(a('layout_alignEnd') || a('layout_alignRight')));
    if (a('layout_alignBaseline')) set('layout_constraintTop_toTopOf', idr(a('layout_alignBaseline')));
    // Brak ograniczeń = lewy górny róg (zachowanie RelativeLayout)
    if (!c['app:layout_constraintStart_toStartOf'] && !c['app:layout_constraintStart_toEndOf'] && !c['app:layout_constraintEnd_toEndOf'] && !c['app:layout_constraintEnd_toStartOf']) set('layout_constraintStart_toStartOf', 'parent');
    if (!c['app:layout_constraintTop_toTopOf'] && !c['app:layout_constraintTop_toBottomOf'] && !c['app:layout_constraintBottom_toBottomOf'] && !c['app:layout_constraintBottom_toTopOf']) set('layout_constraintTop_toTopOf', 'parent');
    // RelativeLayout: wyrównanie do obu krawędzi rodzica rozciąga tylko gdy match – tu bias 0 dla align* bez centrowania
    return c;
  }

  function solveContainer(R, container) {
    const slot = container.ccSlot || container;
    const kids = [...slot.children].filter(k => k.ccNode && !k.classList.contains('gone'));
    if (!kids.length) {
      if (container.style.height === '' && (A(container.ccNode, 'layout_height') || 'wrap_content') === 'wrap_content') slot.style.minHeight = '0px';
      return;
    }
    const isRel = slot.classList.contains('lk-relative');
    const cs = getComputedStyle(slot);
    const padL = parseFloat(cs.paddingLeft) || 0, padT = parseFloat(cs.paddingTop) || 0;
    const W = slot.clientWidth - padL - (parseFloat(cs.paddingRight) || 0);
    const wrapH = (A(container.ccNode, 'layout_height') || 'wrap_content') === 'wrap_content' && !container.style.height;
    let H = slot.clientHeight - padT - (parseFloat(cs.paddingBottom) || 0);

    const infos = kids.map(el => {
      const node = el.ccNode;
      const attrs = isRel ? Object.assign({}, node.attrs, relativeToConstraints(node)) : node.attrs;
      const get = k => attrs['app:' + k];
      const id = CC.layoutXml.idOf(node);
      const m = margins(R, node);
      return { el, node, id, get, m };
    });
    const byId = {};
    infos.forEach(i => { if (i.id) byId[i.id] = i; });

    const target = (info, list) => {
      for (const [k, side] of list) {
        let v = info.get(k);
        if (v) { v = v.replace(/^@\+?id\//, ''); return { t: v, side }; }
      }
      return null;
    };

    function solveAxis(axis, size) {
      const X = AX[axis];
      const pos = new Map();
      infos.forEach(i => { i.s = target(i, X.start); i.e = target(i, X.end); i.next = null; i.prev = null; });
      // Wymiary (dla 'zero' z obu stron ustalane później)
      infos.forEach(i => {
        const mode = i.el.dataset[X.size];
        if (mode === 'match') i.size = size - i.m[X.mS] - i.m[X.mE];
        else if (mode === 'wrap' && axis === 'h' && !i.el.dataset.measured) { i.size = i.el[X.offset] + 1; i.el.dataset.measured = '1'; } // +1: zaokrąglenia subpikselowe
        else i.size = i.el[X.offset];
      });
      // Łańcuchy
      infos.forEach(i => {
        if (i.e && i.e.side === 's' && byId[i.e.t]) {
          const n = byId[i.e.t];
          if (n.s && n.s.t === i.id && n.s.side === 'e') { i.next = n; n.prev = i; }
        }
      });
      const edge = (tgt) => {
        if (!tgt) return null;
        if (tgt.t === 'parent') return tgt.side === 's' ? 0 : size;
        const o = pos.get(byId[tgt.t]);
        if (!o) return undefined;
        return tgt.side === 's' ? o.a : o.b;
      };
      const place = (i, a) => { pos.set(i, { a, b: a + i.size }); };
      // Linie pomocnicze (Guideline) – stała pozycja; Barrier/Group – pomijane
      infos.forEach(i => {
        const t = CC.layoutXml.shortTag(i.node.tag);
        if (t === 'Guideline') {
          const along = (axis === 'h') === (A(i.node, 'orientation') === 'vertical');
          i.size = 0;
          if (!along) { place(i, 0); return; }
          const pct = i.get('layout_constraintGuide_percent');
          const b = dp(R, i.get('layout_constraintGuide_begin'));
          const e = dp(R, i.get('layout_constraintGuide_end'));
          place(i, pct != null ? size * parseFloat(pct) : b != null ? b : e != null ? size - e : 0);
        } else if (t === 'Barrier' || t === 'Group') { i.size = 0; place(i, 0); }
      });
      let progress = true, guard = 0;
      while (progress && guard++ < 50) {
        progress = false;
        for (const i of infos) {
          if (pos.has(i)) continue;
          if (i.prev) continue; // członków łańcucha układa głowa
          if (i.next) { // głowa łańcucha
            const chain = [];
            for (let c = i; c && chain.length < 50; c = c.next) chain.push(c);
            const tail = chain[chain.length - 1];
            const sa = edge(i.s), eb = edge(tail.e);
            if (sa === undefined || eb === undefined) continue;
            const from = sa ?? 0, to = eb ?? size;
            const total = chain.reduce((s, c) => s + c.size + c.m[X.mS] + c.m[X.mE], 0);
            const free = to - from - total;
            const style = i.get(X.chain) || 'spread';
            let cursor = from, gap = 0;
            if (style === 'packed') { cursor = from + free * parseFloat(i.get(X.bias) ?? 0.5); }
            else if (style === 'spread_inside' && chain.length > 1) gap = Math.max(0, free) / (chain.length - 1);
            else { gap = Math.max(0, free) / (chain.length + 1); cursor = from + gap; }
            for (const c of chain) { cursor += c.m[X.mS]; place(c, cursor); cursor += c.size + c.m[X.mE] + gap; }
            progress = true;
            continue;
          }
          const sa = edge(i.s), eb = edge(i.e);
          if (sa === undefined || eb === undefined) continue;
          const mode = i.el.dataset[X.size];
          if (sa != null && eb != null) {
            if (mode === 'zero') i.size = Math.max(0, eb - sa - i.m[X.mS] - i.m[X.mE]);
            const bias = parseFloat(i.get(X.bias) ?? 0.5);
            const free = eb - sa - i.m[X.mS] - i.m[X.mE] - i.size;
            place(i, sa + i.m[X.mS] + free * bias);
          } else if (sa != null) place(i, sa + i.m[X.mS]);
          else if (eb != null) place(i, eb - i.m[X.mE] - i.size);
          else place(i, i.m[X.mS]);
          progress = true;
        }
      }
      // Nierozwiązane (cykle) – w lewym górnym rogu
      infos.forEach(i => { if (!pos.has(i)) place(i, i.m[X.mS]); });
      return pos;
    }

    // Oś pozioma
    const posH = solveAxis('h', W);
    infos.forEach(i => {
      const p = posH.get(i);
      i.el.style.left = (padL + p.a - i.m.l) + 'px';
      i.el.style.width = (p.b - p.a) + 'px';
    });
    // Oś pionowa (po ustaleniu szerokości – wysokość tekstu może się zmienić)
    if (wrapH) H = infos.reduce((s, i) => s + i.el.offsetHeight + i.m.t + i.m.b, 0);
    let posV = solveAxis('v', H);
    if (wrapH) {
      // Dopasuj wysokość kontenera do zawartości
      let min = Infinity, max = 0;
      infos.forEach(i => { const p = posV.get(i); min = Math.min(min, p.a - i.m.t); max = Math.max(max, p.b + i.m.b); });
      if (!isFinite(min)) min = 0;
      H = Math.max(0, max - min);
      posV = solveAxis('v', H);
      slot.style.height = (H + padT + (parseFloat(cs.paddingBottom) || 0)) + 'px';
      slot.dataset.autoH = '1';
    }
    infos.forEach(i => {
      const p = posV.get(i);
      i.el.style.top = (padT + p.a - i.m.t) + 'px';
      if (i.el.dataset.ch === 'zero' || i.el.dataset.ch === 'match') i.el.style.height = (p.b - p.a) + 'px';
    });
  }

  /** Po wstawieniu do DOM: rozwiązuje ograniczenia (od najgłębszych). */
  function layoutPass(R, rootEl) {
    const containers = [...rootEl.querySelectorAll('.lk-constraint, .lk-relative')];
    if (rootEl.classList.contains('lk-constraint') || rootEl.classList.contains('lk-relative')) containers.unshift(rootEl);
    const owners = containers.map(s => s.closest('.v') || s);
    // Reset rozmiarów wyliczonych wcześniej (np. po zmianie tekstu w symulacji)
    containers.forEach(slot => {
      for (const k of slot.children) {
        if (!k.dataset || !k.dataset.cw) continue;
        if (k.dataset.cw !== 'fixed') k.style.width = '';
        if (k.dataset.ch === 'zero' || k.dataset.ch === 'match') k.style.height = '';
        delete k.dataset.measured;
      }
      const owner = slot.closest('.v') || slot;
      if (owner.ccNode && (A(owner.ccNode, 'layout_height') || 'wrap_content') === 'wrap_content' && slot.dataset.autoH) { slot.style.height = ''; }
    });
    // dwa przebiegi: najpierw od środka (rozmiary wrap), potem od zewnątrz (match/0dp)
    for (let pass = 0; pass < 2; pass++) {
      const order = pass === 0 ? owners.slice().reverse() : owners;
      order.forEach(c => { try { solveContainer(R, c); } catch (e) { console.warn('constraint', e); } });
    }
  }

  CC.renderer = {
    M3, createContext, resolveRef, resolveText, resolveColor, dp, attr, margins, paddings,
    applyText, applyContentGravity, gravityFlags, layoutKind,

    /** Renderuje cały layout do elementu-hosta. */
    render(root, host, opts) {
      const R = createContext(opts);
      host.innerHTML = '';
      host.classList.toggle('night', R.night);
      // zmienne CSS Material 3 dla kontrolek
      for (const [k, v] of Object.entries(R.colors)) host.style.setProperty('--md-' + k, v);
      const el = renderNode(R, root, null, null);
      el.classList.add('v-root');
      host.appendChild(el);
      layoutPass(R, el);
      R.rootEl = el;
      return R;
    },

    relayout(R) { if (R && R.rootEl) layoutPass(R, R.rootEl); },

    renderSubtree(R, node, parentNode, parentKind) { return renderNode(R, node, parentNode, parentKind); }
  };
})();
