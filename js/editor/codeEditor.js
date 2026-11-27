/*
 * editor/codeEditor.js – lekki edytor kodu (bez zależności):
 * textarea + warstwa podświetlenia, numery linii, podpowiedzi (Ctrl+Spacja), auto-wcięcia,
 * domykanie nawiasów, Alt+Enter (dodaj import), Ctrl+/ (komentarz), Ctrl+D (duplikuj), Ctrl+Alt+L (formatuj).
 */
(function () {
  'use strict';
  const CC = window.CC;
  const { h } = CC.util;

  const PAIRS = { '(': ')', '[': ']', '{': '}', '"': '"' };
  const KIND_BADGE = { class: 'c', method: 'm', fun: 'f', prop: 'p', var: 'v', keyword: 'k', snippet: 't', value: 'v', attr: 'a', tools: 't', color: '●', const: 'k' };

  class CodeEditor {
    constructor(host, opts) {
      this.opts = opts || {};
      this.lang = this.opts.lang || 'text';
      this.path = this.opts.path || '';
      this.problems = [];
      this.root = h('div', { class: 'ce' });
      this.gutter = h('div', { class: 'ce-gutter' });
      this.lines = h('div', { class: 'ce-lines' });
      this.gutter.appendChild(this.lines);
      this.body = h('div', { class: 'ce-body' });
      this.curLine = h('div', { class: 'ce-curline' });
      this.pre = h('pre', { class: 'ce-hl', 'aria-hidden': 'true' });
      this.ta = h('textarea', { class: 'ce-input', spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off', wrap: 'off' });
      this.popup = h('div', { class: 'ce-popup hidden' });
      this.hint = h('div', { class: 'ce-hint hidden' });
      this.body.append(this.curLine, this.pre, this.ta);
      this.root.append(this.gutter, this.body, this.popup, this.hint);
      host.appendChild(this.root);
      this.ta.value = this.opts.value || '';
      this.bind();
      this.render();
    }

    /* ---------- API ---------- */
    getValue() { return this.ta.value; }
    setValue(v, keepCursor) {
      if (v === this.ta.value) return;
      const s = this.ta.selectionStart;
      this.ta.value = v;
      if (keepCursor) this.ta.setSelectionRange(Math.min(s, v.length), Math.min(s, v.length));
      this.render();
    }
    setLang(lang) { this.lang = lang; this.render(); }
    focus() { this.ta.focus(); }
    setProblems(list) { this.problems = list || []; this.renderGutter(); }
    destroy() { this.root.remove(); }

    revealLine(line, col) {
      const text = this.ta.value;
      let idx = 0;
      for (let i = 1; i < line && idx >= 0; i++) idx = text.indexOf('\n', idx) + 1;
      idx += (col || 1) - 1;
      this.ta.focus();
      this.ta.setSelectionRange(idx, idx);
      const lh = this.lineHeight();
      this.ta.scrollTop = Math.max(0, (line - 5) * lh);
      this.render();
    }

    /* ---------- Rysowanie ---------- */
    lineHeight() { return parseFloat(getComputedStyle(this.ta).lineHeight) || 20; }
    charWidth() {
      if (!this._cw) {
        const probe = h('span', { class: 'ce-probe' }, 'MMMMMMMMMM');
        this.body.appendChild(probe);
        this._cw = probe.getBoundingClientRect().width / 10 || 8;
        probe.remove();
      }
      return this._cw;
    }

    render() {
      const text = this.ta.value;
      this.pre.innerHTML = CC.highlight(this.lang, text) + '\n ';
      this.renderGutter();
      this.syncScroll();
    }

    renderGutter() {
      const n = this.ta.value.split('\n').length;
      const byLine = {};
      this.problems.forEach(p => { (byLine[p.line] = byLine[p.line] || []).push(p); });
      let html = '';
      for (let i = 1; i <= n; i++) {
        const ps = byLine[i];
        const cls = ps ? (ps.some(p => p.severity === 'error') ? ' err' : ' warn') : '';
        const title = ps ? ` title="${CC.util.esc(ps.map(p => p.message).join('\n'))}"` : '';
        html += `<div class="ce-ln${cls}"${title}>${i}</div>`;
      }
      this.lines.innerHTML = html;
      this.updateCurLine();
    }

    syncScroll() {
      const x = this.ta.scrollLeft, y = this.ta.scrollTop;
      this.pre.style.transform = `translate(${-x}px, ${-y}px)`;
      this.lines.style.transform = `translateY(${-y}px)`;
      this.updateCurLine();
    }

    updateCurLine() {
      const pos = this.ta.selectionStart;
      const line = this.ta.value.slice(0, pos).split('\n').length;
      const lh = this.lineHeight();
      const padTop = parseFloat(getComputedStyle(this.ta).paddingTop) || 0;
      this.curLine.style.top = (padTop + (line - 1) * lh - this.ta.scrollTop) + 'px';
      this.curLine.style.height = lh + 'px';
      this.lines.querySelectorAll('.ce-ln.cur').forEach(e => e.classList.remove('cur'));
      const ln = this.lines.children[line - 1];
      if (ln) ln.classList.add('cur');
      if (this.opts.onCursor) {
        const col = pos - this.ta.value.lastIndexOf('\n', pos - 1);
        this.opts.onCursor(line, col);
      }
    }

    /* ---------- Edycja ---------- */
    insert(text, from, to) {
      const ta = this.ta;
      ta.focus();
      if (from != null) ta.setSelectionRange(from, to ?? from);
      let ok = false;
      try { ok = document.execCommand('insertText', false, text); } catch { ok = false; }
      if (!ok) { ta.setRangeText(text, ta.selectionStart, ta.selectionEnd, 'end'); }
      this.changed();
    }

    changed() {
      this.render();
      if (this.opts.onChange) this.opts.onChange(this.ta.value);
    }

    currentLineInfo() {
      const v = this.ta.value, pos = this.ta.selectionStart;
      const start = v.lastIndexOf('\n', pos - 1) + 1;
      let end = v.indexOf('\n', pos);
      if (end < 0) end = v.length;
      return { start, end, text: v.slice(start, end), indent: /^\s*/.exec(v.slice(start, end))[0] };
    }

    bind() {
      const ta = this.ta;
      ta.addEventListener('scroll', () => { this.syncScroll(); this.hidePopup(); });
      ta.addEventListener('input', e => {
        this.changed();
        const ch = e.data;
        if (e.inputType === 'insertText' && ch) {
          if (/[\w.<@"\/:?]/.test(ch) && !this.suppressAuto) this.complete(false);
          else this.hidePopup();
        } else if (e.inputType === 'deleteContentBackward' && !this.popup.classList.contains('hidden')) this.complete(false);
        else this.hidePopup();
      });
      ta.addEventListener('click', () => { this.hidePopup(); this.updateCurLine(); });
      ta.addEventListener('keyup', e => { if (/Arrow|Home|End|Page/.test(e.key)) this.updateCurLine(); });
      ta.addEventListener('blur', () => setTimeout(() => { if (!this.root.contains(document.activeElement)) this.hidePopup(); }, 150));
      ta.addEventListener('keydown', e => this.onKey(e));
    }

    onKey(e) {
      const ta = this.ta;
      const popupOpen = !this.popup.classList.contains('hidden');
      const mod = e.ctrlKey || e.metaKey;

      if (popupOpen) {
        if (e.key === 'ArrowDown') { e.preventDefault(); this.moveSel(1); return; }
        if (e.key === 'ArrowUp') { e.preventDefault(); this.moveSel(-1); return; }
        if (e.key === 'PageDown') { e.preventDefault(); this.moveSel(8); return; }
        if (e.key === 'PageUp') { e.preventDefault(); this.moveSel(-8); return; }
        if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); this.accept(); return; }
        if (e.key === 'Escape') { e.preventDefault(); this.hidePopup(); return; }
      }

      if (mod && e.code === 'Space') { e.preventDefault(); this.complete(true); return; }
      if (mod && e.key === 's') { e.preventDefault(); CC.project.saveNow(); CC.bus.emit('status', CC.t('status.saved')); return; }
      if (mod && e.key === '/') { e.preventDefault(); this.toggleComment(); return; }
      if (mod && (e.key === 'd' || e.key === 'D') && !e.shiftKey) { e.preventDefault(); this.duplicateLine(); return; }
      if (mod && e.altKey && (e.key === 'l' || e.key === 'L')) { e.preventDefault(); this.format(); return; }
      if (e.altKey && e.key === 'Enter') { e.preventDefault(); this.quickFix(); return; }

      if (e.key === 'Tab') {
        e.preventDefault();
        if (ta.selectionStart !== ta.selectionEnd && ta.value.slice(ta.selectionStart, ta.selectionEnd).includes('\n')) this.indentSelection(e.shiftKey ? -1 : 1);
        else if (!e.shiftKey) this.insert('    ');
        return;
      }

      if (e.key === 'Enter' && !mod) {
        e.preventDefault();
        const v = ta.value, pos = ta.selectionStart;
        const { indent } = this.currentLineInfo();
        const prev = v.slice(0, pos).trimEnd().slice(-1);
        const next = v.slice(ta.selectionEnd).match(/^[ \t]*(.)?/)[1];
        let extra = '';
        if (prev === '{' || prev === '(' || prev === '[' || (prev === '>' && this.lang === 'xml' && !/\/>\s*$|<\/[\w.:]*>\s*$|-->\s*$|\?>\s*$/.test(v.slice(0, pos)))) extra = '    ';
        if (this.lang === 'kotlin' && /->\s*$/.test(v.slice(0, pos))) extra = '    ';
        if (extra && ((prev === '{' && next === '}') || (prev === '(' && next === ')') || (prev === '[' && next === ']') || (prev === '>' && next === '<'))) {
          this.insert('\n' + indent + extra + '\n' + indent);
          const p = ta.selectionStart - 1 - indent.length;
          ta.setSelectionRange(p, p);
          this.updateCurLine();
        } else this.insert('\n' + indent + extra);
        return;
      }

      if (e.key === 'Backspace' && !mod && ta.selectionStart === ta.selectionEnd) {
        const v = ta.value, p = ta.selectionStart;
        const a = v[p - 1], b = v[p];
        if (a && PAIRS[a] === b && (a !== '"' || this.lang === 'kotlin')) { e.preventDefault(); this.insert('', p - 1, p + 1); return; }
        // usuwanie wcięcia o 4 spacje
        const { start } = this.currentLineInfo();
        const before = v.slice(start, p);
        if (/^ +$/.test(before) && before.length >= 4 && before.length % 4 === 0) { e.preventDefault(); this.insert('', p - 4, p); return; }
      }

      if (e.key.length === 1 && !mod && !e.altKey) {
        const v = ta.value, p = ta.selectionStart, sel = ta.selectionStart !== ta.selectionEnd;
        const ch = e.key;
        // przeskocz istniejący znak zamykający
        if ((ch === ')' || ch === ']' || ch === '}' || ch === '"') && v[p] === ch && !sel) {
          e.preventDefault(); ta.setSelectionRange(p + 1, p + 1); this.updateCurLine(); return;
        }
        if (PAIRS[ch] && !(ch === '"' && /\w$/.test(v.slice(0, p)))) {
          const nextCh = v[p];
          if (!nextCh || /[\s)\]};,]/.test(nextCh) || sel) {
            e.preventDefault();
            const inner = v.slice(ta.selectionStart, ta.selectionEnd);
            this.suppressAuto = true;
            this.insert(ch + inner + PAIRS[ch]);
            this.suppressAuto = false;
            const np = ta.selectionStart - 1;
            ta.setSelectionRange(np - inner.length, np);
            this.updateCurLine();
            if (ch === '"' && this.lang === 'xml') this.complete(false);
            return;
          }
        }
        // XML: automatyczne zamknięcie znacznika po ">"
        if (ch === '>' && this.lang === 'xml' && !sel) {
          const before = v.slice(0, p);
          const m = /<([\w.:-]+)(?:\s[^<>]*)?$/.exec(before);
          if (m && !before.endsWith('/') && !before.endsWith('-') && !before.endsWith('?')) {
            e.preventDefault();
            this.insert('></' + m[1] + '>');
            const np = ta.selectionStart - m[1].length - 3;
            ta.setSelectionRange(np, np);
            this.updateCurLine();
            return;
          }
        }
        if (ch === '}' && /^\s*$/.test(v.slice(v.lastIndexOf('\n', p - 1) + 1, p))) {
          // dedent zamykającej klamry
          const ls = v.lastIndexOf('\n', p - 1) + 1;
          const cur = v.slice(ls, p);
          if (cur.length >= 4) { e.preventDefault(); this.insert(cur.slice(4) + '}', ls, p); return; }
        }
      }
    }

    indentSelection(dir) {
      const ta = this.ta, v = ta.value;
      const s = v.lastIndexOf('\n', ta.selectionStart - 1) + 1;
      const e = ta.selectionEnd;
      const block = v.slice(s, e);
      const out = block.split('\n').map(l => dir > 0 ? '    ' + l : l.replace(/^ {1,4}/, '')).join('\n');
      this.insert(out, s, e);
      ta.setSelectionRange(s, s + out.length);
    }

    toggleComment() {
      const ta = this.ta, v = ta.value;
      const s = v.lastIndexOf('\n', ta.selectionStart - 1) + 1;
      let e = v.indexOf('\n', Math.max(ta.selectionEnd - 1, ta.selectionStart));
      if (e < 0) e = v.length;
      const block = v.slice(s, e);
      let out;
      if (this.lang === 'xml') {
        const m = /^(\s*)<!--\s?([\s\S]*?)\s?-->\s*$/.exec(block);
        out = m ? m[1] + m[2] : block.replace(/^(\s*)([\s\S]*)$/, '$1<!-- $2 -->');
      } else {
        const lines = block.split('\n');
        const all = lines.every(l => /^\s*\/\//.test(l) || !l.trim());
        out = lines.map(l => all ? l.replace(/^(\s*)\/\/ ?/, '$1') : (l.trim() ? '//' + l : l)).join('\n');
      }
      this.insert(out, s, e);
    }

    duplicateLine() {
      const { end, text } = this.currentLineInfo();
      const col = this.ta.selectionStart - (end - text.length);
      this.insert('\n' + text, end, end);
      const p = end + 1 + col;
      this.ta.setSelectionRange(p, p);
      this.updateCurLine();
    }

    /** Ctrl+Alt+L – formatowanie (XML layoutu przez parser, Kotlin – wcięcia wg nawiasów). */
    format() {
      const v = this.ta.value;
      let out = v;
      if (this.lang === 'xml' && /\/res\/layout\//.test(this.path)) {
        const p = CC.layoutXml.parse(v);
        if (p.root) out = CC.layoutXml.serialize(p.root);
      } else if (this.lang === 'kotlin') {
        let depth = 0;
        out = v.split('\n').map(line => {
          const t = line.trim();
          const code = t.replace(/"(?:[^"\\]|\\.)*"/g, '""').replace(/\/\/.*$/, '');
          const opens = (code.match(/[{(]/g) || []).length;
          const closes = (code.match(/[})]/g) || []).length;
          const lead = /^[})\]]+/.exec(code);
          const d = Math.max(0, depth - (lead ? lead[0].length : 0));
          depth = Math.max(0, depth + opens - closes);
          const cont = /^\./.test(t) ? 1 : 0;
          return t ? '    '.repeat(d + cont) + t : '';
        }).join('\n');
      }
      if (out !== v) { this.insert(out, 0, v.length); CC.bus.emit('status', CC.t('status.formatted')); }
    }

    /** Alt+Enter – dodaj brakujący import dla klasy pod kursorem. */
    quickFix() {
      const v = this.ta.value, p = this.ta.selectionStart;
      const left = /[A-Za-z_]\w*$/.exec(v.slice(0, p));
      const right = /^\w*/.exec(v.slice(p));
      const word = (left ? left[0] : '') + (right ? right[0] : '');
      const imp = CC.androidApi.importOf(word);
      if (imp && this.ensureImports([imp])) CC.bus.emit('status', CC.t('status.importAdded', { name: imp }));
      else CC.bus.emit('status', CC.t('status.noFix'));
    }

    ensureImports(list) {
      if (this.lang !== 'kotlin' || !list) return false;
      let v = this.ta.value;
      const missing = list.filter(i => i && !new RegExp(`^import[ \\t]+${i.replace(/\./g, '\\.')}[ \\t]*$`, 'm').test(v));
      if (!missing.length) return false;
      const keep = this.ta.selectionStart;
      // wstaw alfabetycznie w blok importów
      const importRe = /^import[ \t]+[\w.]+[ \t]*$/gm;
      const imports = v.match(importRe) || [];
      const all = [...new Set([...imports.map(s => s.trim()), ...missing.map(i => 'import ' + i)])].sort();
      let start, end;
      if (imports.length) {
        start = v.search(importRe);
        const last = imports[imports.length - 1];
        end = v.lastIndexOf(last) + last.length;
      } else {
        const pk = /^package[ \t]+[\w.]+[ \t]*$/m.exec(v);
        start = end = pk ? pk.index + pk[0].length : 0;
        all[0] = (pk ? '\n\n' : '') + all[0];
        all[all.length - 1] += pk ? '' : '\n';
      }
      const block = all.join('\n');
      const delta = block.length - (end - start);
      this.insert(block, start, end);
      const np = keep + delta;
      this.ta.setSelectionRange(np, np);
      this.updateCurLine();
      return true;
    }

    /* ---------- Podpowiedzi ---------- */
    complete(explicit) {
      const res = CC.completion.get({ lang: this.lang, text: this.ta.value, pos: this.ta.selectionStart, path: this.path });
      if (!res || !res.items.length || (!explicit && !res.prefix && !/[.<"\/@]$/.test(this.ta.value.slice(0, this.ta.selectionStart)))) { this.hidePopup(); return; }
      this.res = res;
      this.sel = 0;
      this.showPopup();
    }

    showPopup() {
      const { items, prefix } = this.res;
      this.popup.innerHTML = '';
      items.forEach((it, i) => {
        const label = CC.util.esc(it.label);
        const pl = prefix ? label.replace(new RegExp('^(' + prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'i'), '<b>$1</b>') : label;
        const row = h('div', { class: 'ce-item' + (i === 0 ? ' sel' : '') },
          h('span', { class: 'ce-kind k-' + (it.kind || 'value') }, KIND_BADGE[it.kind] || 'v'),
          h('span', { class: 'ce-label', html: pl }),
          h('span', { class: 'ce-detail' }, it.detail || ''));
        row.addEventListener('mousedown', ev => { ev.preventDefault(); this.sel = i; this.accept(); });
        this.popup.appendChild(row);
      });
      // pozycja przy kursorze
      const v = this.ta.value;
      const pos = this.res.from;
      const line = v.slice(0, pos).split('\n').length - 1;
      const col = pos - (v.lastIndexOf('\n', pos - 1) + 1);
      const lh = this.lineHeight(), cw = this.charWidth();
      const cs = getComputedStyle(this.ta);
      const x = this.gutter.offsetWidth + parseFloat(cs.paddingLeft) + col * cw - this.ta.scrollLeft;
      let y = parseFloat(cs.paddingTop) + (line + 1) * lh - this.ta.scrollTop + 2;
      this.popup.classList.remove('hidden');
      const ph = Math.min(this.popup.scrollHeight, 260);
      if (y + ph > this.root.clientHeight && y - lh - ph > 0) y = y - lh - ph - 4;
      this.popup.style.left = Math.max(0, Math.min(x - 22, this.root.clientWidth - 320)) + 'px';
      this.popup.style.top = y + 'px';
    }

    hidePopup() { this.popup.classList.add('hidden'); this.res = null; }

    moveSel(d) {
      const n = this.res.items.length;
      this.sel = (this.sel + d + n) % n;
      [...this.popup.children].forEach((r, i) => r.classList.toggle('sel', i === this.sel));
      const r = this.popup.children[this.sel];
      if (r) r.scrollIntoView({ block: 'nearest' });
    }

    accept() {
      if (!this.res) return;
      const it = this.res.items[this.sel];
      const from = this.res.from, to = this.ta.selectionStart;
      // usuń resztę słowa za kursorem przy zastępowaniu
      let end = to;
      const after = /^[\w]*/.exec(this.ta.value.slice(to))[0];
      if (after && this.lang === 'kotlin') end += after.length;
      let text = it.insert || it.label;
      const { indent } = this.currentLineInfo();
      text = text.replace(/\n/g, '\n' + indent);
      const caret = text.indexOf('$0');
      text = text.replace('$0', '');
      // XML: nie dubluj zamykającego cudzysłowu
      this.hidePopup();
      this.suppressAuto = true;
      this.insert(text, from, end);
      this.suppressAuto = false;
      if (caret >= 0) { const p = from + caret; this.ta.setSelectionRange(p, p); this.updateCurLine(); }
      if (it.imports) this.ensureImports(it.imports);
      if (it.kind === 'class' && this.lang === 'kotlin' && !it.imports) {
        const imp = CC.androidApi.importOf(it.label);
        if (imp) this.ensureImports([imp]);
      }
      // po wstawieniu "R." lub "binding." – od razu kolejne podpowiedzi
      if (/\.$/.test(text) || (this.lang === 'xml' && /="$/.test(this.ta.value.slice(0, this.ta.selectionStart)))) setTimeout(() => this.complete(false), 0);
    }
  }

  CC.CodeEditor = CodeEditor;
})();
