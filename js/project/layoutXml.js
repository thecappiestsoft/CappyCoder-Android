/*
 * project/layoutXml.js – parsowanie i zapis layoutów XML (format zgodny z Android Studio).
 * Węzeł: { uid, tag, attrs: {nazwa: wartość}, children: [] }
 */
(function () {
  'use strict';
  const CC = window.CC;

  const NS = {
    android: 'http://schemas.android.com/apk/res/android',
    app: 'http://schemas.android.com/apk/res-auto',
    tools: 'http://schemas.android.com/tools'
  };

  function elToNode(el) {
    const node = { uid: CC.util.uid(), tag: el.tagName, attrs: {}, children: [] };
    for (const a of el.attributes) {
      if (a.name.startsWith('xmlns')) continue;
      node.attrs[a.name] = a.value;
    }
    for (const c of el.children) node.children.push(elToNode(c));
    return node;
  }

  function attrRank(name) {
    if (name === 'android:id') return [0, ''];
    if (name === 'style') return [1, ''];
    if (name === 'android:layout_width') return [2, ''];
    if (name === 'android:layout_height') return [3, ''];
    if (name.startsWith('android:layout_')) return [4, name];
    if (name.startsWith('android:')) return [5, name];
    if (name.startsWith('app:')) return [6, name];
    if (name.startsWith('tools:')) return [7, name];
    return [8, name];
  }

  function sortAttrs(names) {
    return names.sort((a, b) => {
      const ra = attrRank(a), rb = attrRank(b);
      return ra[0] - rb[0] || ra[1].localeCompare(rb[1]);
    });
  }

  function escAttr(v) {
    return String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function usesPrefix(node, prefix) {
    if (Object.keys(node.attrs).some(k => k.startsWith(prefix + ':'))) return true;
    return node.children.some(c => usesPrefix(c, prefix));
  }

  function nodeToXml(node, indent, isRoot) {
    const pad = '    '.repeat(indent);
    const apad = pad + '    ';
    const lines = [];
    if (isRoot) {
      lines.push(`xmlns:android="${NS.android}"`);
      if (usesPrefix(node, 'app')) lines.push(`xmlns:app="${NS.app}"`);
      if (usesPrefix(node, 'tools')) lines.push(`xmlns:tools="${NS.tools}"`);
    }
    // puste wartości atrybutów są błędem AAPT – nie zapisujemy ich
    for (const name of sortAttrs(Object.keys(node.attrs))) {
      const v = node.attrs[name];
      if (v == null || String(v).trim() === '') continue;
      lines.push(`${name}="${escAttr(v)}"`);
    }
    let s = `${pad}<${node.tag}`;
    if (lines.length) s += '\n' + lines.map(l => apad + l).join('\n');
    if (!node.children.length) return s + ' />';
    s += '>\n\n';
    s += node.children.map(c => nodeToXml(c, indent + 1, false)).join('\n\n');
    s += `\n\n${pad}</${node.tag}>`;
    return s;
  }

  CC.layoutXml = {
    NS,

    /** Zwraca {root} lub {error} */
    parse(text) {
      const doc = new DOMParser().parseFromString(text, 'application/xml');
      const err = doc.querySelector('parsererror');
      if (err) {
        const msg = (err.textContent || 'XML error').split('\n').filter(Boolean).slice(0, 2).join(' ');
        return { error: msg };
      }
      return { root: elToNode(doc.documentElement) };
    },

    serialize(root) {
      return `<?xml version="1.0" encoding="utf-8"?>\n${nodeToXml(root, 0, true)}\n`;
    },

    walk(node, fn, parent = null, depth = 0) {
      if (fn(node, parent, depth) === false) return false;
      for (const c of node.children) if (CC.layoutXml.walk(c, fn, node, depth + 1) === false) return false;
    },

    find(root, uid) {
      let found = null;
      CC.layoutXml.walk(root, n => { if (n.uid === uid) { found = n; return false; } });
      return found;
    },

    parentOf(root, uid) {
      let found = null;
      CC.layoutXml.walk(root, (n, p) => { if (n.uid === uid) { found = p; return false; } });
      return found;
    },

    idOf(node) {
      const v = node.attrs['android:id'];
      return v ? v.replace(/^@\+?id\//, '') : null;
    },

    findById(root, id) {
      let found = null;
      CC.layoutXml.walk(root, n => { if (CC.layoutXml.idOf(n) === id) { found = n; return false; } });
      return found;
    },

    ids(root) {
      const out = [];
      CC.layoutXml.walk(root, n => { const id = CC.layoutXml.idOf(n); if (id) out.push({ id, tag: n.tag }); });
      return out;
    },

    uniqueId(root, base) {
      base = base.charAt(0).toLowerCase() + base.slice(1);
      const ids = new Set(CC.layoutXml.ids(root).map(i => i.id));
      if (!ids.has(base)) return base;
      let i = 2;
      while (ids.has(base + i)) i++;
      return base + i;
    },

    clone(node) {
      return {
        uid: CC.util.uid(), tag: node.tag, attrs: Object.assign({}, node.attrs),
        children: node.children.map(c => CC.layoutXml.clone(c))
      };
    },

    /** Nazwa klasy bez pakietu (np. com.google...MaterialButton → MaterialButton) */
    shortTag(tag) { return tag.split('.').pop(); }
  };
})();
