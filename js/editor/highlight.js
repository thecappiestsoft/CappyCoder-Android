/*
 * editor/highlight.js – podświetlanie składni (Kotlin / Gradle KTS, XML, TOML/properties, YAML, Markdown).
 * Zwraca HTML ze <span class="tk-...">. Kolory zdefiniowane w css/editor.css (motyw Darcula / IntelliJ Light).
 */
(function () {
  'use strict';
  const CC = window.CC;
  const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const span = (cls, s) => `<span class="tk-${cls}">${esc(s)}</span>`;

  const KT_KEYWORDS = new Set(('package import class interface fun val var if else when for while do return break continue object ' +
    'companion data sealed enum open abstract override private protected public internal lateinit const in is as typealias ' +
    'try catch finally throw this super null true false by init get set constructor inline suspend operator infix vararg ' +
    'reified crossinline noinline out annotation inner tailrec external actual expect value where it field').split(' '));
  const KT_TYPES = new Set('Int Long Short Byte Float Double Boolean Char String Unit Any Nothing Array List MutableList Map MutableMap Set MutableSet'.split(' '));

  function kotlin(src) {
    let out = '';
    const re = /(\/\/[^\n]*)|(\/\*[\s\S]*?(?:\*\/|$))|("""[\s\S]*?(?:"""|$))|("(?:\\.|[^"\\\n])*"?)|('(?:\\.|[^'\\\n])*'?)|(@[A-Za-z_]\w*)|(\b0[xX][\da-fA-F_]+[lLuU]*\b|\b\d[\d_]*(?:\.\d+)?(?:[eE][+-]?\d+)?[fFdDlLuU]*\b)|([A-Za-z_]\w*)|(\s+)|([^\sA-Za-z_\d])/g;
    let m;
    let prevSig = ''; // poprzedni znaczący token
    while ((m = re.exec(src))) {
      const [tok, lc, bc, tq, str, chr, ann, num, id, ws, op] = m;
      if (lc || bc) out += span('comment', tok);
      else if (tq || str) out += stringWithTemplates(tok);
      else if (chr) out += span('string', tok);
      else if (ann) out += span('annotation', tok);
      else if (num) out += span('number', tok);
      else if (id) {
        const next = src.slice(re.lastIndex).match(/^\s*([(<{])/);
        if (KT_KEYWORDS.has(id)) out += span('keyword', id);
        else if (prevSig === 'fun') out += span('fn-decl', id);
        else if (KT_TYPES.has(id) || /^[A-Z]/.test(id)) out += span(/^[A-Z][A-Z0-9_]+$/.test(id) && id.length > 1 ? 'const' : 'type', id);
        else if (next && next[1] === '(') out += span('fn', id);
        else if (next && next[1] === '{' && prevSig !== '.') out += span('fn', id);
        else if (prevSig === '.') out += span('prop', id);
        else out += esc(id);
      } else if (ws) out += ws.replace(/[<>&]/g, c => esc(c));
      else out += span('op', op);
      if (!ws) prevSig = tok;
    }
    return out;
  }

  function stringWithTemplates(s) {
    let out = '';
    const re = /(\$\{[^}]*\}?)|(\$[A-Za-z_]\w*)|(\\.)|([^$\\]+|[$\\])/g;
    let m;
    while ((m = re.exec(s))) {
      if (m[1] || m[2]) out += span('tpl', m[0]);
      else if (m[3]) out += span('escape', m[0]);
      else out += span('string', m[0]);
    }
    return out;
  }

  function xml(src) {
    let out = '';
    const re = /(<!--[\s\S]*?(?:-->|$))|(<\?[\s\S]*?(?:\?>|$))|(<!\[CDATA\[[\s\S]*?(?:\]\]>|$))|(<\/?)([\w:.-]*)|(\/?>)|([\w:.-]+)(\s*=\s*)?|("[^"]*"?|'[^']*'?)|(&\w+;)|([^<>"'&\w]+|[\s\S])/g;
    let inTag = false;
    let m;
    while ((m = re.exec(src))) {
      const [tok, cm, pi, cdata, open, tagName, close, name, eq, val, ent] = m;
      if (cm) out += span('comment', tok);
      else if (pi) out += span('prolog', tok);
      else if (cdata) out += span('string', tok);
      else if (open !== undefined && open) {
        inTag = true;
        out += span('punct', open) + tagNameHtml(tagName || '');
      } else if (close) { inTag = false; out += span('punct', close); }
      else if (name && inTag) {
        const i = name.indexOf(':');
        out += i > 0 ? span('ns', name.slice(0, i + 1)) + span('attr', name.slice(i + 1)) : span('attr', name);
        if (eq) out += span('punct', eq);
      } else if (val && inTag) out += attrValue(val);
      else if (ent) out += span('entity', tok);
      else out += esc(tok);
    }
    return out;
  }

  function tagNameHtml(t) {
    const i = t.lastIndexOf('.');
    if (i > 0) return span('tag-pkg', t.slice(0, i + 1)) + span('tag', t.slice(i + 1));
    return span('tag', t);
  }

  function attrValue(v) {
    if (/^["']@|^["']\?/.test(v)) return span('ref', v);
    return span('value', v);
  }

  function props(src) {
    return src.split('\n').map(line => {
      if (/^\s*[#!]/.test(line)) return span('comment', line);
      const sec = /^(\s*)(\[[^\]]*\])(.*)$/.exec(line);
      if (sec) return esc(sec[1]) + span('keyword', sec[2]) + esc(sec[3]);
      const kv = /^(\s*)([\w.\-]+)(\s*[=:]\s*)(.*)$/.exec(line);
      if (kv) {
        let v = kv[4];
        let vh = /^".*"$/.test(v.trim()) ? span('string', v) : v.replace(/("[^"]*")|(\b\d[\d.]*\b)|([^"\d]+|\d)/g, (mm, s, n) => s ? span('string', s) : n ? span('number', n) : esc(mm));
        return esc(kv[1]) + span('attr', kv[2]) + span('punct', kv[3]) + vh;
      }
      return esc(line);
    }).join('\n');
  }

  function yaml(src) {
    return src.split('\n').map(line => {
      const c = line.indexOf('#');
      let code = line, comment = '';
      if (c >= 0 && !/["'][^"']*#/.test(line.slice(0, c + 1))) { code = line.slice(0, c); comment = line.slice(c); }
      const kv = /^(\s*-?\s*)([\w.\-/ ]+?)(:)(\s.*|$)/.exec(code);
      let html;
      if (kv) html = esc(kv[1]) + span('attr', kv[2]) + span('punct', kv[3]) + kv[4].replace(/("[^"]*"|'[^']*')|(\$\{\{[^}]*\}\})|([^"'$]+|[\s\S])/g, (mm, s, t) => s ? span('string', s) : t ? span('tpl', t) : esc(mm));
      else html = esc(code);
      return html + (comment ? span('comment', comment) : '');
    }).join('\n');
  }

  function markdown(src) {
    return src.split('\n').map(line => {
      if (/^#{1,6}\s/.test(line)) return span('keyword', line);
      if (/^```/.test(line)) return span('comment', line);
      return esc(line).replace(/`([^`]+)`/g, '<span class="tk-string">`$1`</span>').replace(/\*\*([^*]+)\*\*/g, '<span class="tk-type">**$1**</span>');
    }).join('\n');
  }

  CC.highlight = function (lang, src) {
    switch (lang) {
      case 'kotlin': return kotlin(src);
      case 'xml': return xml(src);
      case 'props': return props(src);
      case 'yaml': return yaml(src);
      case 'markdown': return markdown(src);
      default: return esc(src);
    }
  };
})();
