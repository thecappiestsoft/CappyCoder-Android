/*
 * editor/completion.js – podpowiedzi kodu (Kotlin i XML) w stylu IntelliJ / Android Studio.
 * get({lang, text, pos}) → { from, items: [{label, kind, detail, insert, imports?}] }
 */
(function () {
  'use strict';
  const CC = window.CC;
  const API = () => CC.androidApi;

  const KT_KEYWORDS = ['val', 'var', 'fun', 'if', 'else', 'when', 'for', 'while', 'return', 'class', 'object', 'override', 'private',
    'public', 'internal', 'protected', 'lateinit', 'const', 'companion', 'data', 'import', 'package', 'null', 'true', 'false', 'this',
    'super', 'in', 'is', 'as', 'try', 'catch', 'finally', 'throw', 'break', 'continue', 'interface', 'enum', 'open', 'abstract', 'suspend', 'init'];

  const camel = s => s.replace(/_([a-z0-9])/g, (m, c) => c.toUpperCase());

  /* ---------- Informacje o projekcie ---------- */

  function allLayoutIds() {
    const out = [];
    const seen = new Set();
    CC.project.layouts().forEach(l => {
      const parsed = CC.layoutXml.parse(CC.project.get(CC.project.layoutPath(l)) || '');
      if (!parsed.root) return;
      CC.layoutXml.ids(parsed.root).forEach(i => { if (!seen.has(i.id)) { seen.add(i.id); out.push({ ...i, layout: l }); } });
    });
    return out;
  }

  function layoutIds(layout) {
    const parsed = CC.layoutXml.parse(CC.project.get(CC.project.layoutPath(layout)) || '');
    return parsed.root ? CC.layoutXml.ids(parsed.root) : [];
  }

  function bindingLayout(text) {
    const m = /(\w+)Binding\b/.exec(text);
    if (!m) return null;
    return m[1].replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase();
  }

  /* ---------- Indeks symboli projektu (klasy, funkcje, właściwości) ---------- */
  let symCache = { key: '', data: null };
  function projectSymbols() {
    const paths = CC.project.paths().filter(p => /\.kt$/.test(p));
    const key = paths.map(p => p + ':' + (CC.project.get(p) || '').length).join('|');
    if (symCache.key === key && symCache.data) return symCache.data;
    const classes = new Map(), funs = [], props = [];
    const memberItems = c => {
      const out = [];
      (c.ctorParams || []).filter(p => p.isProp).forEach(p => out.push({ label: p.name, kind: 'prop', detail: c.name }));
      (c.props || []).forEach(p => out.push({ label: p.name, kind: 'prop', detail: (p.type || '') + ' · ' + c.name }));
      (c.funs || []).forEach(f => out.push({ label: f.name, kind: 'method', detail: '(' + f.params.map(x => x.name).join(', ') + ')' + (f.ret ? ': ' + f.ret : ''), insert: f.name + '(' + (f.params.length ? '$0' : '') + ')' + (f.params.length ? '' : '$0') }));
      (c.entries || []).forEach(e => out.push({ label: e.name, kind: 'const', detail: 'enum ' + c.name }));
      if ((c.entries || []).length) out.push({ label: 'entries', kind: 'prop', detail: 'List<' + c.name + '>' }, { label: 'values()', kind: 'method', detail: 'Array<' + c.name + '>' }, { label: 'valueOf', kind: 'method', insert: 'valueOf($0)', detail: '(name: String)' });
      if (c.companion) memberItems(c.companion).forEach(x => out.push(x));
      return out;
    };
    for (const p of paths) {
      let ast;
      try { ast = CC.kotlin.parseFile(CC.project.get(p) || ''); } catch (e) { continue; }
      const reg = (c, outer) => {
        if (!c.name) return;
        const entry = { name: c.name, kind: c.kind, superName: c.superName, members: memberItems(c), statics: [], path: p, line: c.line };
        if (c.companion) entry.statics = memberItems(c.companion);
        if (c.kind === 'object') entry.statics = entry.members;
        if ((c.entries || []).length) entry.statics = entry.members.filter(m => m.kind === 'const' || /entries|values|valueOf/.test(m.label));
        (c.classes || []).forEach(n => { entry.statics.push({ label: n.name, kind: 'class', detail: (n.kind || 'class') + ' ' + c.name + '.' + n.name }); reg(n, c); });
        classes.set(outer ? outer.name + '.' + c.name : c.name, entry);
        if (!classes.has(c.name)) classes.set(c.name, entry);
      };
      (ast.classes || []).forEach(c => reg(c, null));
      (ast.funs || []).forEach(f => funs.push({ label: f.name, kind: 'fun', detail: (f.receiver ? f.receiver + '.' : '') + '(' + f.params.map(x => x.name).join(', ') + ')', receiver: f.receiver, insert: f.name + '(' + (f.params.length ? '$0' : '') + ')' + (f.params.length ? '' : '$0') }));
      (ast.props || []).forEach(pr => props.push({ label: pr.name, kind: 'prop', detail: pr.type || 'top-level', receiver: pr.receiver }));
    }
    symCache = { key, data: { classes, funs, props } };
    return symCache.data;
  }

  /** Parametry funkcji i lambd widoczne w pliku (uproszczenie: cały plik). */
  function localNames(text, pos) {
    const out = [];
    const fm = /\bfun\s+(?:<[^>]*>\s*)?[\w.]+\s*\(([^)]*)\)/g;
    let m;
    while ((m = fm.exec(text))) m[1].split(',').forEach(a => { const n = /(?:vararg\s+)?(\w+)\s*:\s*([\w.<>?]+)/.exec(a.trim()); if (n) out.push({ label: n[1], kind: 'var', detail: n[2] }); });
    const lm = /\{\s*\(?([\w\s,]+?)\)?\s*->/g;
    while ((m = lm.exec(text))) m[1].split(',').map(x => x.trim()).filter(x => /^\w+$/.test(x) && x !== '_').forEach(n => out.push({ label: n, kind: 'var', detail: 'lambda' }));
    const cm = /\b(?:class)\s+\w+\s*\(([^)]*)\)/g;
    while ((m = cm.exec(text))) m[1].split(',').forEach(a => { const n = /(?:val|var)?\s*(\w+)\s*:\s*([\w.<>?]+)/.exec(a.trim()); if (n) out.push({ label: n[1], kind: 'prop', detail: n[2] }); });
    // "it" wewnątrz lambdy
    const before = text.slice(0, pos);
    let depth = 0;
    for (let i = before.length - 1; i >= 0; i--) { const ch = before[i]; if (ch === '}') depth++; else if (ch === '{') { if (depth === 0) { if (!/->[^{}]*$/.test(before.slice(i))) out.push({ label: 'it', kind: 'var', detail: 'lambda parameter' }); break; } depth--; } }
    return out;
  }

  /** Klasa, w której stoi kursor (ostatnia deklaracja class przed pozycją). */
  function enclosingClass(text, pos) {
    const re = /\b(?:class|object)\s+(\w+)/g;
    let m, last = null;
    while ((m = re.exec(text)) && m.index < pos) last = m[1];
    return last;
  }

  /* ---------- Wnioskowanie typów (uproszczone) ---------- */

  function declaredType(text, name) {
    const esc = name.replace(/[$]/g, '\\$');
    let m = new RegExp(`(?:val|var)\\s+${esc}\\s*:\\s*([\\w.]+)`).exec(text);
    if (m) return m[1];
    m = new RegExp(`(?:val|var)\\s+${esc}\\s*=\\s*findViewById<([\\w.]+)>`).exec(text);
    if (m) return m[1];
    m = new RegExp(`(?:val|var)\\s+${esc}\\s*:\\s*([\\w.]+)\\s*=`).exec(text);
    if (m) return m[1];
    m = new RegExp(`(?:val|var)\\s+${esc}\\s*=\\s*binding\\.(\\w+)`).exec(text);
    if (m) return typeOfBindingMember(text, m[1]);
    m = new RegExp(`(?:val|var)\\s+${esc}\\s*=\\s*([A-Z][\\w.]*)\\s*[(.]`).exec(text);
    if (m) return m[1] === 'AlertDialog.Builder' || /AlertDialog\.Builder/.test(m[0]) ? 'AlertDialog.Builder' : m[1];
    m = new RegExp(`(?:val|var)\\s+${esc}\\s*=\\s*"`).exec(text);
    if (m) return 'String';
    m = new RegExp(`(?:val|var)\\s+${esc}\\s*=\\s*-?\\d+\\b(?!\\.)`).exec(text);
    if (m) return 'Int';
    m = new RegExp(`(?:val|var)\\s+${esc}\\s*=\\s*(?:mutableListOf|arrayListOf)`).exec(text);
    if (m) return 'MutableList';
    m = new RegExp(`(?:val|var)\\s+${esc}\\s*=\\s*listOf`).exec(text);
    if (m) return 'List';
    m = new RegExp(`(?:val|var)\\s+${esc}\\s*=\\s*.*\\.text\\.toString\\(\\)`).exec(text);
    if (m) return 'String';
    return null;
  }

  function typeOfBindingMember(text, member) {
    const layout = bindingLayout(text);
    if (!layout) return 'View';
    const id = layoutIds(layout).find(i => camel(i.id) === member);
    return id ? CC.widgets.kotlinClassOf(id.tag) : 'View';
  }

  function memberType(cls, name) {
    const sym = projectSymbols().classes.get(cls);
    if (sym) { const it = sym.members.find(i => i.label === name); if (it && it.kind === 'prop') { const tt = /^([\w.]+)/.exec(it.detail || ''); return tt && /^[A-Z]/.test(tt[1]) ? tt[1] : null; } }
    const items = API().membersOf(cls, false);
    const it = items.find(i => i.label === name);
    if (it && it.type) return it.type.replace(/[?<].*$/, '').replace(/^Builder$/, 'AlertDialog.Builder');
    if (name === 'text') return 'CharSequence';
    return null;
  }

  /** Typ wyrażenia "a.b.c" (bez ostatniej kropki). */
  function typeOfChain(text, expr) {
    expr = expr.replace(/\s+/g, '');
    // findViewById<Button>(R.id.x)
    let m = /findViewById<([\w.]+)>\([^)]*\)$/.exec(expr);
    if (m) return m[1];
    if (/^"(?:[^"\\]|\\.)*"$/.test(expr)) return 'String';
    if (/\)$/.test(expr)) {
      // a.b(...) → typ zwracany metody
      const inner = expr.replace(/\((?:[^()]|\([^()]*\))*\)$/, '');
      const idx = inner.lastIndexOf('.');
      if (idx < 0) {
        if (/^[A-Z]/.test(inner)) return inner;
        return null;
      }
      const recv = typeOfChain(text, inner.slice(0, idx));
      const name = inner.slice(idx + 1);
      if (!recv) return null;
      if (/^[A-Z]/.test(inner.slice(0, idx)) && API().has(inner.slice(0, idx))) {
        const st = API().membersOf(inner.slice(0, idx), true).find(i => i.label === name);
        return st && st.type ? st.type.replace(/[?<].*$/, '') : null;
      }
      return memberType(recv, name);
    }
    const parts = expr.split('.');
    let type;
    const first = parts[0];
    if (first === 'this') type = enclosingClass(text, text.length) || 'AppCompatActivity';
    else if (first === 'binding' && parts.length > 1) { type = typeOfBindingMember(text, parts[1]); parts.splice(0, 2, '__'); }
    else if (/^[A-Z]/.test(first)) type = first;
    else type = declaredType(text, first) || (first === 'intent' ? 'Intent' : null);
    for (let i = 1; i < parts.length && type; i++) {
      if (parts[i] === '__') continue;
      type = memberType(type, parts[i]);
    }
    return type;
  }

  /* ---------- Kotlin ---------- */

  function kotlinItems(text, pos, explicit) {
    const before = text.slice(0, pos);
    const wm = /[A-Za-z_]\w*$/.exec(before);
    const prefix = wm ? wm[0] : '';
    const from = pos - prefix.length;
    const pre = before.slice(0, from);
    let items = [];

    // Wewnątrz stringa/komentarza – brak podpowiedzi (poza ${...})
    const line = pre.slice(pre.lastIndexOf('\n') + 1);
    if (/\/\//.test(line.replace(/"(?:[^"\\]|\\.)*"/g, ''))) return null;
    const quotes = (line.replace(/\\"/g, '').match(/"/g) || []).length;
    if (quotes % 2 === 1 && !/\$\{[^}]*$/.test(line) && !/\$$/.test(line)) return null;

    if (pre.endsWith('.')) {
      const recvMatch = /((?:[\w]+(?:<[\w.,\s]*>)?(?:\((?:[^()]|\([^()]*\))*\))?\s*\.\s*)*[\w]+(?:<[\w.,\s]*>)?(?:\((?:[^()]|\([^()]*\))*\))?|"(?:[^"\\]|\\.)*")\s*\.$/.exec(pre);
      const recv = recvMatch ? recvMatch[1].replace(/\s+/g, '') : '';
      if (recv === 'R') items = ['id', 'layout', 'string', 'color', 'drawable', 'mipmap', 'array', 'dimen', 'style', 'menu'].map(k => ({ label: k, kind: 'class', detail: 'R.' + k }));
      else if (/^R\.(\w+)$/.test(recv)) items = rItems(/^R\.(\w+)$/.exec(recv)[1]);
      else if (recv === 'binding') {
        const layout = bindingLayout(text);
        items = (layout ? layoutIds(layout) : []).map(i => ({ label: camel(i.id), kind: 'prop', detail: CC.widgets.kotlinClassOf(i.tag) }));
        items.push({ label: 'root', kind: 'prop', detail: 'View' });
      } else if (/^[A-Z][\w]*(\.[A-Z]\w*)?$/.test(recv) && projectSymbols().classes.has(recv)) {
        items = projectSymbols().classes.get(recv).statics.slice();
      } else if (/^[A-Z][\w]*(\.[A-Z]\w*)?$/.test(recv) && API().has(recv)) {
        items = API().membersOf(recv, true);
        if (recv === 'AlertDialog') items.push({ label: 'Builder', kind: 'class', insert: 'Builder(this)', detail: '(context: Context)' });
      } else {
        const type = typeOfChain(text, recv);
        const sym = type && projectSymbols().classes.get(type);
        if (sym) {
          items = sym.members.slice();
          const base = (sym.superName || '').replace(/<.*$/, '');
          if (base && API().has(base)) items = items.concat(API().membersOf(base, false));
          else if (base && projectSymbols().classes.get(base)) items = items.concat(projectSymbols().classes.get(base).members);
        } else if (type && API().has(type)) items = API().membersOf(type, false);
        else if (type && /Binding$/.test(type)) items = [];
        else items = API().membersOf('View', false).concat(API().membersOf('TextView', false));
      }
      return { from, prefix, items: filter(items, prefix, true) };
    }

    if (!prefix && !explicit) return null;
    const seen = new Set();
    const push = it => { if (!seen.has(it.label)) { seen.add(it.label); items.push(it); } };
    // parametry, zmienne lambd, it
    localNames(text, pos).forEach(push);
    // symbole projektu: klasy, funkcje, właściwości najwyższego poziomu
    const syms = projectSymbols();
    syms.classes.forEach((c, name) => { if (!name.includes('.')) push({ label: name, kind: 'class', detail: (c.kind === 'object' ? 'object' : c.superName ? ': ' + c.superName : 'class') + ' · ' + c.path.split('/').pop() }); });
    syms.funs.filter(f => !f.receiver).forEach(push);
    syms.props.filter(p => !p.receiver).forEach(push);
    // składowe bieżącej klasy (wywołanie bez this.)
    const encl = enclosingClass(text, pos);
    if (encl && syms.classes.get(encl)) {
      const ec = syms.classes.get(encl);
      ec.members.forEach(push);
      const base = (ec.superName || '').replace(/<.*$/, '');
      if (base && API().has(base)) API().membersOf(base, false).forEach(push);
    }
    // identyfikatory z pliku
    const idRe = /\b(?:val|var|fun)\s+(\w+)/g;
    let m;
    while ((m = idRe.exec(text))) if (m[1] !== prefix) push({ label: m[1], kind: /fun\s+$/.test(text.slice(Math.max(0, m.index), m.index + 4)) ? 'method' : 'var', detail: 'local' });
    KT_KEYWORDS.forEach(k => push({ label: k, kind: 'keyword', detail: '' }));
    API().GLOBALS.forEach(g => push(g));
    API().classNames().forEach(c => push({ label: c, kind: 'class', detail: API().API[c].pkg, imports: API().importOf(c) ? [API().importOf(c)] : null }));
    // klasy aktywności z projektu
    CC.project.activities().forEach(a => push({ label: a.name, kind: 'class', detail: 'Activity' }));
    // ViewBinding
    CC.project.layouts().forEach(l => {
      const b = l.split('_').map(s => s[0].toUpperCase() + s.slice(1)).join('') + 'Binding';
      push({ label: b, kind: 'class', detail: 'ViewBinding', imports: [`${CC.project.data.pkg}.databinding.${b}`] });
    });
    API().SNIPPETS.forEach(s => push({ ...s, kind: 'snippet' }));
    return { from, prefix, items: filter(items, prefix, explicit) };
  }

  function rItems(kind) {
    const vals = CC.project.values();
    switch (kind) {
      case 'id': return allLayoutIds().map(i => ({ label: i.id, kind: 'prop', detail: `${CC.widgets.kotlinClassOf(i.tag)} · ${i.layout}` }));
      case 'layout': return CC.project.layouts().map(l => ({ label: l, kind: 'prop', detail: 'layout' }));
      case 'string': return Object.entries(vals.string).map(([k, v]) => ({ label: k, kind: 'prop', detail: '"' + v + '"' }));
      case 'color': return Object.entries(vals.color).map(([k, v]) => ({ label: k, kind: 'prop', detail: v }));
      case 'array': return Object.keys(vals.array).map(k => ({ label: k, kind: 'prop', detail: 'string-array' }));
      case 'dimen': return Object.entries(vals.dimen).map(([k, v]) => ({ label: k, kind: 'prop', detail: v }));
      case 'drawable': case 'mipmap': case 'menu': {
        const set = new Set();
        CC.project.paths().forEach(p => { const m = new RegExp(`/res/${kind}[\\w-]*/(\\w+)\\.`).exec(p); if (m) set.add(m[1]); });
        return [...set].map(k => ({ label: k, kind: 'prop', detail: kind }));
      }
      default: return [];
    }
  }

  /* ---------- XML ---------- */

  function xmlItems(text, pos, path) {
    const before = text.slice(0, pos);
    const lastOpen = before.lastIndexOf('<');
    const lastClose = before.lastIndexOf('>');
    const inTag = lastOpen > lastClose;
    const isLayout = /\/res\/layout/.test(path || '');
    const isValues = /\/res\/values/.test(path || '');
    const isManifest = /AndroidManifest\.xml$/.test(path || '');

    // Wartość atrybutu
    const valM = /([\w:]+)\s*=\s*"([^"]*)$/.exec(before);
    if (inTag && valM) {
      const [, attr, typed] = valM;
      const from = pos - typed.length;
      return { from, prefix: typed, items: filter(valueItems(attr, typed, text), typed, true) };
    }

    // Nazwa znacznika
    const tagM = /<([\w.]*)$/.exec(before);
    if (tagM) {
      const prefix = tagM[1];
      let items;
      if (isLayout) {
        const seen = new Set();
        items = [];
        CC.widgets.PALETTE.forEach(p => {
          if (seen.has(p.tag)) return; seen.add(p.tag);
          items.push({ label: p.tag, kind: 'class', detail: CC.layoutXml.shortTag(p.tag), insert: tagSnippet(p) });
        });
      } else if (isValues) items = ['string', 'color', 'dimen', 'style', 'item', 'string-array', 'integer', 'bool', 'plurals'].map(t => ({ label: t, kind: 'class', detail: 'resource', insert: t === 'string' ? 'string name="$0"></string>' : t === 'color' ? 'color name="$0">#FF000000</color>' : t === 'style' ? 'style name="$0" parent="">\n</style>' : t }));
      else if (isManifest) items = ['activity', 'uses-permission', 'service', 'receiver', 'provider', 'meta-data', 'intent-filter', 'action', 'category'].map(t => ({ label: t, kind: 'class', detail: 'manifest', insert: t === 'activity' ? 'activity\n    android:name=".$0"\n    android:exported="false" />' : t === 'uses-permission' ? 'uses-permission android:name="android.permission.$0" />' : t }));
      else items = [];
      return { from: pos - prefix.length, prefix, items: filter(items, prefix) };
    }

    // Nazwa atrybutu
    if (inTag) {
      const am = /\s([\w:]*)$/.exec(before);
      if (am) {
        const prefix = am[1];
        let names = CC.widgets.ALL_ATTRS;
        if (isManifest) names = ['android:name', 'android:exported', 'android:label', 'android:theme', 'android:icon', 'android:screenOrientation', 'android:parentActivityName', 'android:windowSoftInputMode'];
        if (isValues) names = ['name', 'parent', 'translatable', 'formatted'];
        const tagName = (/<([\w.]+)/.exec(before.slice(lastOpen)) || [])[1] || '';
        const common = (CC.widgets.COMMON[CC.layoutXml.shortTag(tagName)] || []);
        const items = names.map(n => ({ label: n, kind: n.startsWith('tools:') ? 'tools' : 'attr', detail: common.includes(n) ? '★' : '', insert: `${n}="$0"`, boost: common.includes(n) ? 2 : (/layout_(width|height)/.test(n) ? 1 : 0) }));
        return { from: pos - prefix.length, prefix, items: filter(items, prefix) };
      }
    }
    return null;
  }

  function tagSnippet(p) {
    const attrs = [`android:layout_width="${p.size.w}"`, `android:layout_height="${p.size.h}"`];
    return `${p.tag}\n    ${attrs.join('\n    ')}$0 />`;
  }

  function valueItems(attr, typed, text) {
    const vals = CC.project.values();
    const items = [];
    const add = (label, kind = 'value', detail = '') => items.push({ label, kind, detail });
    const T = CC.widgets.ATTR_TYPES[attr];
    if (/layout_constraint\w+_to\w+Of/.test(attr)) {
      add('parent', 'keyword');
      const parsed = CC.layoutXml.parse(text);
      (parsed.root ? CC.layoutXml.ids(parsed.root) : []).forEach(i => add('@+id/' + i.id, 'prop', CC.layoutXml.shortTag(i.tag)));
      return items;
    }
    if (/layout_(below|above|toEndOf|toStartOf|align\w+)$/.test(attr) && !/Parent/.test(attr)) {
      const parsed = CC.layoutXml.parse(text);
      (parsed.root ? CC.layoutXml.ids(parsed.root) : []).forEach(i => add('@id/' + i.id, 'prop'));
      return items;
    }
    if (attr === 'android:id') { add('@+id/', 'value'); return items; }
    if (T && T.options) T.options.filter(Boolean).forEach(o => add(o, 'value'));
    if (T && T.type === 'color') {
      Object.entries(vals.color).forEach(([k, v]) => add('@color/' + k, 'color', v));
      ['?attr/colorPrimary', '?attr/colorSecondary', '?attr/colorSurface', '?attr/colorOnSurface', '@android:color/white', '@android:color/black', '@android:color/transparent', '#FF6750A4'].forEach(c => add(c, 'color'));
    }
    if ((T && T.type === 'string') || /text|hint|title|label|contentDescription/i.test(attr)) {
      Object.entries(vals.string).forEach(([k, v]) => add('@string/' + k, 'prop', v));
    }
    if (attr === 'android:entries') Object.keys(vals.array).forEach(k => add('@array/' + k, 'prop'));
    if (T && T.type === 'drawable' || /src|icon|background|drawable/i.test(attr)) {
      rItems('drawable').forEach(d => add('@drawable/' + d.label, 'prop'));
      rItems('mipmap').forEach(d => add('@mipmap/' + d.label, 'prop'));
      ['@android:drawable/ic_menu_add', '@android:drawable/ic_menu_delete', '@android:drawable/ic_menu_edit', '@android:drawable/ic_menu_search', '@android:drawable/ic_menu_send', '@android:drawable/ic_menu_share', '@android:drawable/ic_menu_camera', '@android:drawable/btn_star_big_on', '@android:drawable/ic_dialog_info'].forEach(d => add(d, 'value'));
    }
    if (T && T.type === 'dim') ['0dp', '4dp', '8dp', '12dp', '16dp', '24dp', '32dp'].forEach(d => add(d));
    if (attr === 'layout') CC.project.layouts().forEach(l => add('@layout/' + l, 'prop'));
    if (attr === 'tools:context') CC.project.activities().forEach(a => add('.' + a.name, 'class'));
    if (attr === 'android:name' && /uses-permission/.test(text)) ['android.permission.INTERNET', 'android.permission.CAMERA', 'android.permission.ACCESS_FINE_LOCATION', 'android.permission.VIBRATE', 'android.permission.POST_NOTIFICATIONS', 'android.permission.RECORD_AUDIO'].forEach(p => add(p));
    if (attr === 'android:exported' || (T && T.options && T.options.includes('true'))) { /* już dodane */ }
    else if (/^(android|app):(is|single|checkable|clickable|exported|enabled)/.test(attr)) { add('true'); add('false'); }
    return items;
  }

  /* ---------- Filtrowanie / ranking ---------- */

  function score(label, prefix) {
    if (!prefix) return 1;
    const l = label.toLowerCase(), p = prefix.toLowerCase();
    if (label.startsWith(prefix)) return 100 - label.length * 0.01;
    if (l.startsWith(p)) return 90 - label.length * 0.01;
    // dopasowanie "camel humps": tvM → textViewMain, sOCL → setOnClickListener
    const humps = label.replace(/[a-z0-9]/g, '').toLowerCase();
    if (humps.startsWith(p)) return 70;
    let i = 0;
    for (const ch of l) { if (ch === p[i]) i++; if (i === p.length) break; }
    if (i === p.length && l[0] === p[0]) return 40;
    const at = l.indexOf(p);
    if (at > 0) return 30 - at * 0.1;
    return 0;
  }

  function filter(items, prefix, keepAllIfEmpty) {
    const scored = items.map(it => ({ it, s: score(it.label.replace(/^@\+?\w*\/?/, m => (prefix.startsWith('@') ? m : '')), prefix) + (it.boost || 0) }))
      .filter(x => x.s > 0 || (keepAllIfEmpty && !prefix))
      .filter(x => x.it.label !== prefix);
    scored.sort((a, b) => b.s - a.s || a.it.label.localeCompare(b.it.label));
    return scored.slice(0, 80).map(x => x.it);
  }

  CC.completion = {
    get({ lang, text, pos, path, explicit }) {
      try {
        if (lang === 'kotlin') return kotlinItems(text, pos, explicit);
        if (lang === 'xml') return xmlItems(text, pos, path);
      } catch (e) { console.warn('completion', e); }
      return null;
    },
    typeOfChain, projectSymbols, enclosingClass
  };
})();
