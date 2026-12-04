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
      this.marks = h('div', { class: 'ce-marks' });
      this.ghost = h('div', { class: 'ce-ghost hidden' });
      this.body.append(this.curLine, this.marks, this.pre, this.ghost, this.ta);
      this.root.append(this.gutter, this.body, this.popup, this.hint);
      host.appendChild(this.root);
      this.ta.value = this.opts.value || '';
      this.bind();
      this.render();
      this._fontOff = CC.bus.on ? CC.bus.on('editor:font', () => { this._cw = 0; this.render(); this.updateCurLine(); }) : null;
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
    destroy() { this.root.remove(); if (typeof this._fontOff === 'function') this._fontOff(); }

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
      this.marks.style.transform = `translate(${-x}px, ${-y}px)`;
      if (!this.ghost.classList.contains('hidden')) this.placeGhost();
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
      if (this.findBar && !this.findBar.classList.contains('hidden')) this.findAll();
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
        if ((e.inputType === 'insertText' || e.inputType === 'insertCompositionText' || e.inputType === 'insertReplacementText') && ch) {
          const last = ch.slice(-1);
          if (/[\w.<@"\/:?]/.test(last) && !this.suppressAuto) this.complete(false);
          else this.hidePopup();
        } else if (e.inputType === 'deleteContentBackward' && !this.popup.classList.contains('hidden')) this.complete(false);
        else this.hidePopup();
        if (!this.suppressAuto) this.updateGhost(); else this.hideGhost();
      });
      ta.addEventListener('click', e => {
        this.hidePopup(); this.hideGhost(); this.updateCurLine();
        if ((e.ctrlKey || e.metaKey) && this.lang === 'kotlin') this.gotoDecl();
      });
      ta.addEventListener('mousemove', e => { ta.classList.toggle('link-mode', (e.ctrlKey || e.metaKey) && this.lang === 'kotlin'); });
      this.root.addEventListener('wheel', e => {
        if (!(e.ctrlKey || e.metaKey)) return;
        e.preventDefault();
        CC.editorFont.set(CC.editorFont.size + (e.deltaY < 0 ? 1 : -1));
      }, { passive: false });
      ta.addEventListener('keyup', e => { if (/Arrow|Home|End|Page/.test(e.key)) this.updateCurLine(); });
      ta.addEventListener('blur', () => setTimeout(() => { if (!this.root.contains(document.activeElement)) this.hidePopup(); }, 150));
      ta.addEventListener('keydown', e => this.onKey(e));
    }

    onKey(e) {
      const ta = this.ta;
      const popupOpen = !this.popup.classList.contains('hidden');
      const mod = e.ctrlKey || e.metaKey;

      const ghostOn = !this.ghost.classList.contains('hidden');
      if (ghostOn && e.key === 'Tab' && !e.shiftKey && !popupOpen) { e.preventDefault(); this.acceptGhost(); return; }
      if (ghostOn && e.key === 'ArrowRight' && mod && !popupOpen) { e.preventDefault(); this.acceptGhost(true); return; }
      if (ghostOn && !['Shift', 'Control', 'Alt', 'Meta'].includes(e.key) && !(popupOpen && /Arrow(Up|Down)|Page/.test(e.key))) this.hideGhost();
      if (e.key === 'Escape' && this.findBar && !this.findBar.classList.contains('hidden') && !popupOpen) { e.preventDefault(); this.closeFind(); return; }
      if (mod && !e.shiftKey && (e.key === 'f' || e.key === 'F')) { e.preventDefault(); this.openFind(false); return; }
      if (mod && !e.shiftKey && (e.key === 'r' || e.key === 'R' || e.key === 'h' || e.key === 'H')) { e.preventDefault(); this.openFind(true); return; }
      if (mod && e.shiftKey && (e.key === 'f' || e.key === 'F')) { e.preventDefault(); CC.actions.findInFiles(this.selectedWord()); return; }
      if (e.key === 'F3') { e.preventDefault(); this.findNext(e.shiftKey ? -1 : 1); return; }
      if (mod && (e.key === 'b' || e.key === 'B')) { e.preventDefault(); this.gotoDecl(); return; }
      if ((mod || e.altKey) && (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !popupOpen && !(e.altKey && mod)) { e.preventDefault(); this.wordMove(e.key === 'ArrowRight' ? 1 : -1, e.shiftKey); return; }
      if (mod && (e.key === '=' || e.key === '+')) { e.preventDefault(); CC.editorFont.set(CC.editorFont.size + 1); return; }
      if (mod && e.key === '-') { e.preventDefault(); CC.editorFont.set(CC.editorFont.size - 1); return; }
      if (mod && e.key === '0') { e.preventDefault(); CC.editorFont.set(13); return; }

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
            else if (!inner) { this.hidePopup(); this.updateGhost(); }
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
      else CC.bus.emit('status', CC.t('status.alreadyFormatted'));
    }

    /** Alt+Enter – dodaj brakujący import dla klasy pod kursorem. */
    quickFix() {
      const v = this.ta.value, p = this.ta.selectionStart;
      const left = /[A-Za-z_]\w*$/.exec(v.slice(0, p));
      const right = /^\w*/.exec(v.slice(p));
      const word = (left ? left[0] : '') + (right ? right[0] : '');
      let imp = CC.androidApi.importOf(word);
      if (!imp && CC.lint.forFile) {
        const line = v.slice(0, p).split('\n').length;
        const pr = CC.lint.forFile(this.path).find(x => x.fix === 'import' && (x.line === line || (x.fqn || '').endsWith('.' + word)));
        if (pr) imp = pr.fqn;
      }
      if (!imp && CC.lint.forFile) { const any = CC.lint.forFile(this.path).filter(x => x.fix === 'import').map(x => x.fqn); if (any.length && this.ensureImports(any)) { CC.bus.emit('status', CC.t('status.importsFixed', { n: any.length })); return; } }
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
      const res = CC.completion.get({ lang: this.lang, text: this.ta.value, pos: this.ta.selectionStart, path: this.path, explicit });
      if (!res || !res.items.length || (!explicit && !res.prefix && !/[.<"\/@:]$/.test(this.ta.value.slice(0, this.ta.selectionStart)))) {
        this.hidePopup();
        if (explicit) CC.bus.emit('status', CC.t('status.noSuggestions'));
        return;
      }
      this.res = res;
      this.sel = 0;
      this.showPopup();
      this.updateGhost();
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

    hidePopup() { this.popup.classList.add('hidden'); this.res = null; if (this.ghostText && this.ghost && !this.ghost.classList.contains('hidden')) this.hideGhost(); }

    moveSel(d) {
      const n = this.res.items.length;
      this.sel = (this.sel + d + n) % n;
      [...this.popup.children].forEach((r, i) => r.classList.toggle('sel', i === this.sel));
      const r = this.popup.children[this.sel];
      if (r) r.scrollIntoView({ block: 'nearest' });
      this.updateGhost();
    }

    /* ---------- Podpowiedzi „w tle” (ghost text, jak Copilot – lokalnie, bez AI) ---------- */
    caretXY(pos) {
      const v = this.ta.value;
      const line = v.slice(0, pos).split('\n').length - 1;
      const col = pos - (v.lastIndexOf('\n', pos - 1) + 1);
      const cs = getComputedStyle(this.ta);
      return { x: parseFloat(cs.paddingLeft) + col * this.charWidth() - this.ta.scrollLeft, y: parseFloat(cs.paddingTop) + line * this.lineHeight() - this.ta.scrollTop, line, col };
    }

    /** Wylicza sugestię: dokończenie wybranej podpowiedzi albo typowy dalszy ciąg linii. */
    ghostSuggestion() {
      const ta = this.ta, v = ta.value, p = ta.selectionStart;
      if (p !== ta.selectionEnd || CC.editorFont.ghost === false) return '';
      const popupOpen = !this.popup.classList.contains('hidden') && this.res;
      if (popupOpen) {
        const it = this.res.items[this.sel];
        const prefix = this.res.prefix || '';
        if (it && prefix && it.label.startsWith(prefix) && it.label.length > prefix.length && !it.insert) return it.label.slice(prefix.length);
        return '';
      }
      const lineStart = v.lastIndexOf('\n', p - 1) + 1;
      let lineEnd = v.indexOf('\n', p); if (lineEnd < 0) lineEnd = v.length;
      const before = v.slice(lineStart, p), after = v.slice(p, lineEnd);
      if (!/^[\s)\]}"]*$/.test(after) || !before.trim()) return '';
      if (this.lang === 'kotlin') {
        const acts = CC.project.activities().map(a => a.name);
        const curAct = /class\s+(\w+)\s*:\s*\w*Activity/.exec(v);
        const other = acts.find(a => !curAct || a !== curAct[1]) || 'SecondActivity';
        const rules = [
          [/\.setOnClickListener\s*$/, ' {\n    $0\n}'],
          [/\.setOnLongClickListener\s*$/, ' {\n    $0\n    true\n}'],
          [/Toast\.makeText\($/, 'this, "$0", Toast.LENGTH_SHORT).show()'],
          [/Log\.[diewv]\($/, '"TAG", "$0")'],
          [/startActivity\($/, `Intent(this, ${other}::class.java)$0`],
          [/Intent\($/, `this, ${other}::class.java$0`],
          [/\bprintln\($/, '"$0"'],
          [/fun onCreate\($/, 'savedInstanceState: Bundle?'],
          [/lifecycleScope\.launch\s*$/, ' {\n    $0\n}'],
          [/viewModelScope\.launch\s*$/, ' {\n    $0\n}'],
          [/\.observe\($/, 'this) { value ->\n    $0\n}'],
          [/\.addTextChangedListener\s*$/, ' {\n    $0\n}'],
          [/AlertDialog\.Builder\(this\)\s*$/, '\n    .setTitle("$0")\n    .setMessage("")\n    .setPositiveButton("OK", null)\n    .show()'],
          [/\bfor \($/, 'i in 0 until 10$0'],
          [/\brepeat\($/, '3) {\n    $0\n}'],
          [/\bwhen \($/, 'x$0'],
          [/getSharedPreferences\($/, '"prefs", MODE_PRIVATE)$0'],
          [/^\s*override fun onResume\(\)\s*\{?$/, ''],
          [/findViewById<$/, 'Button>(R.id.$0)'],
          [/\.text\s*=\s*$/, '"$0"'],
          [/^\s*super\.$/, 'onCreate(savedInstanceState)']
        ];
        for (const [re, sug] of rules) if (sug && re.test(before)) return sug;
      }
      // powtórzenie: dokończ linię tak jak podobną linię w pliku (najbliższą powyżej)
      const cur = before.trimStart();
      if (cur.length >= 3) {
        const lines = v.slice(0, lineStart).split('\n').reverse().concat(v.slice(lineEnd + 1).split('\n'));
        for (const l of lines) {
          const tl = l.trimStart();
          if (tl.length > cur.length + 1 && tl.startsWith(cur)) {
            const rest = tl.slice(cur.length);
            if (/^\W?$/.test(rest)) continue;
            return rest.replace(/\s*\{\s*$/, ' {');
          }
        }
      }
      return '';
    }

    updateGhost() {
      clearTimeout(this._ghostT);
      this._ghostT = setTimeout(() => {
        const g = this.ghostSuggestion();
        if (!g || document.activeElement !== this.ta) { this.hideGhost(); return; }
        this.ghostText = g;
        const { indent } = this.currentLineInfo();
        this.ghost.textContent = g.replace(/\$0/g, '').replace(/\n/g, '\n' + indent);
        this.ghost.classList.remove('hidden');
        this.placeGhost();
      }, 60);
    }

    placeGhost() {
      const { x, y } = this.caretXY(this.ta.selectionStart);
      this.ghost.style.left = x + 'px';
      this.ghost.style.top = y + 'px';
    }

    hideGhost() { clearTimeout(this._ghostT); this.ghost.classList.add('hidden'); this.ghostText = ''; }

    /** Tab – przyjmij całą sugestię; Ctrl+→ – tylko następne słowo. */
    acceptGhost(wordOnly) {
      let g = this.ghostText;
      if (!g) return;
      if (!this.popup.classList.contains('hidden') && this.res) { this.hideGhost(); this.accept(); return; }
      if (wordOnly) { const m = /^\s*[\w$]+|^\s*\W/.exec(g.replace(/\$0/g, '')); g = m ? m[0] : g; }
      const { indent } = this.currentLineInfo();
      let text = g.replace(/\n/g, '\n' + indent);
      const caret = text.indexOf('$0');
      text = text.replace(/\$0/g, '');
      const from = this.ta.selectionStart;
      // auto-domknięty nawias za kursorem jest już w sugestii – nie dubluj go
      const v0 = this.ta.value;
      let to = from;
      const tail = /^[)\]}"]*/.exec(v0.slice(from, (v0.indexOf('\n', from) + 1 || v0.length + 1) - 1))[0];
      for (const c of tail) { if (text.slice(to - from).includes(c) || text.includes(c)) to++; else break; }
      this.hideGhost();
      this.suppressAuto = true;
      this.insert(text, from, to);
      this.suppressAuto = false;
      if (caret >= 0) { this.ta.setSelectionRange(from + caret, from + caret); this.updateCurLine(); }
      if (/Toast|Intent|Log\./.test(text) && this.lang === 'kotlin') this.ensureImports(['android.widget.Toast', 'android.content.Intent', 'android.util.Log'].filter(i => text.includes(i.split('.').pop())));
    }

    /* ---------- Nawigacja po słowach (Ctrl+←/→, także przez koniec linii) ---------- */
    wordMove(dir, select) {
      const ta = this.ta, v = ta.value;
      const anchor = ta.selectionDirection === 'backward' ? ta.selectionEnd : ta.selectionStart;
      let p = ta.selectionDirection === 'backward' ? ta.selectionStart : ta.selectionEnd;
      if (!select && ta.selectionStart !== ta.selectionEnd) p = dir > 0 ? ta.selectionEnd : ta.selectionStart;
      const isW = c => /[\w$]/.test(c || '');
      if (dir > 0) {
        if (v[p] === '\n') p++;
        else {
          while (p < v.length && (v[p] === ' ' || v[p] === '\t')) p++;
          if (isW(v[p])) { while (p < v.length && isW(v[p])) p++; }
          else if (p < v.length && v[p] !== '\n') { const c = v[p]; while (p < v.length && v[p] === c) p++; }
        }
      } else {
        if (v[p - 1] === '\n') p--;
        else {
          while (p > 0 && (v[p - 1] === ' ' || v[p - 1] === '\t')) p--;
          if (isW(v[p - 1])) { while (p > 0 && isW(v[p - 1])) p--; }
          else if (p > 0 && v[p - 1] !== '\n') { const c = v[p - 1]; while (p > 0 && v[p - 1] === c) p--; }
        }
      }
      if (select) {
        if (p < anchor) ta.setSelectionRange(p, anchor, 'backward'); else ta.setSelectionRange(anchor, p, 'forward');
      } else ta.setSelectionRange(p, p);
      this.ensureCaretVisible();
      this.updateCurLine();
    }

    ensureCaretVisible() {
      const { x, y } = this.caretXY(this.ta.selectionDirection === 'backward' ? this.ta.selectionStart : this.ta.selectionEnd);
      const lh = this.lineHeight();
      if (y < 0) this.ta.scrollTop += y - lh;
      else if (y + lh * 2 > this.ta.clientHeight) this.ta.scrollTop += y + lh * 2 - this.ta.clientHeight;
      if (x < 40) this.ta.scrollLeft = Math.max(0, this.ta.scrollLeft + x - 40);
      else if (x > this.ta.clientWidth - 40) this.ta.scrollLeft += x - this.ta.clientWidth + 40;
    }

    selectedWord() {
      const ta = this.ta;
      const sel = ta.value.slice(ta.selectionStart, ta.selectionEnd);
      if (sel && !sel.includes('\n')) return sel;
      return this.wordAt(ta.selectionStart).word;
    }

    wordAt(p) {
      const v = this.ta.value;
      const l = /[\w$]*$/.exec(v.slice(0, p))[0];
      const r = /^[\w$]*/.exec(v.slice(p))[0];
      return { word: l + r, start: p - l.length, end: p + r.length };
    }

    /* ---------- Znajdź / zamień (Ctrl+F, Ctrl+R) ---------- */
    openFind(replace) {
      if (!this.findBar) this.buildFind();
      this.findBar.classList.remove('hidden');
      this.findBar.classList.toggle('with-replace', !!replace);
      const w = this.selectedWord();
      if (w && this.ta.selectionStart !== this.ta.selectionEnd) this.fInput.value = w;
      this.fInput.focus();
      this.fInput.select();
      this.findAll();
    }

    closeFind() {
      if (!this.findBar) return;
      this.findBar.classList.add('hidden');
      this.marks.innerHTML = '';
      this.ta.focus();
    }

    buildFind() {
      const t = k => CC.t(k);
      this.fInput = h('input', { class: 'ce-f-in', placeholder: t('find.find'), spellcheck: 'false' });
      this.rInput = h('input', { class: 'ce-f-in', placeholder: t('find.replace'), spellcheck: 'false' });
      this.fCase = h('button', { class: 'ce-f-tog', title: t('find.case') }, 'Aa');
      this.fWord = h('button', { class: 'ce-f-tog', title: t('find.word') }, 'W');
      this.fRegex = h('button', { class: 'ce-f-tog', title: t('find.regex') }, '.*');
      this.fCount = h('span', { class: 'ce-f-count' });
      [this.fCase, this.fWord, this.fRegex].forEach(b => b.addEventListener('click', () => { b.classList.toggle('on'); this.findAll(); }));
      const btn = (label, title, fn) => h('button', { class: 'ce-f-btn', title, onclick: fn, html: label });
      this.findBar = h('div', { class: 'ce-find hidden' },
        h('div', { class: 'ce-f-row' }, this.fInput, this.fCase, this.fWord, this.fRegex, this.fCount,
          btn(CC.util.icon('chevU', 14), t('find.prev') + ' (Shift+F3)', () => this.findNext(-1)),
          btn(CC.util.icon('chevD', 14), t('find.next') + ' (F3)', () => this.findNext(1)),
          btn(CC.util.icon('replace', 14), t('find.toggleReplace'), () => { this.findBar.classList.toggle('with-replace'); }),
          btn(CC.util.icon('close', 12), t('dialog.close') + ' (Esc)', () => this.closeFind())),
        h('div', { class: 'ce-f-row ce-f-rep' }, this.rInput,
          h('button', { class: 'ce-f-text', onclick: () => this.replaceOne() }, t('find.replaceOne')),
          h('button', { class: 'ce-f-text', onclick: () => this.replaceAll() }, t('find.replaceAll'))));
      this.fInput.addEventListener('input', () => this.findAll());
      this.fInput.addEventListener('keydown', e => {
        if (e.key === 'Enter') { e.preventDefault(); this.findNext(e.shiftKey ? -1 : 1); }
        if (e.key === 'Escape') { e.preventDefault(); this.closeFind(); }
        if (e.key === 'F3') { e.preventDefault(); this.findNext(e.shiftKey ? -1 : 1); }
      });
      this.rInput.addEventListener('keydown', e => {
        if (e.key === 'Enter') { e.preventDefault(); if (e.ctrlKey || e.metaKey) this.replaceAll(); else this.replaceOne(); }
        if (e.key === 'Escape') { e.preventDefault(); this.closeFind(); }
      });
      this.root.appendChild(this.findBar);
    }

    findRegex() {
      const q = this.fInput ? this.fInput.value : '';
      if (!q) return null;
      let src = this.fRegex.classList.contains('on') ? q : q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (this.fWord.classList.contains('on')) src = '\\b' + src + '\\b';
      try { return new RegExp(src, 'g' + (this.fCase.classList.contains('on') ? '' : 'i')); } catch (e) { return null; }
    }

    findAll() {
      const re = this.findRegex();
      this.matches = [];
      if (re) { let m; const v = this.ta.value; while ((m = re.exec(v)) && this.matches.length < 2000) { if (!m[0].length) { re.lastIndex++; continue; } this.matches.push([m.index, m.index + m[0].length]); } }
      this.fCount.textContent = this.fInput.value ? (this.matches.length ? `${this.curMatchIndex() + 1}/${this.matches.length}` : CC.t('find.none')) : '';
      this.fCount.classList.toggle('none', !!this.fInput.value && !this.matches.length);
      this.renderMarks();
    }

    curMatchIndex() {
      const s = this.ta.selectionStart;
      const i = this.matches.findIndex(m => m[0] === s && m[1] === this.ta.selectionEnd);
      return i;
    }

    renderMarks() {
      const lh = this.lineHeight(), cw = this.charWidth();
      const cs = getComputedStyle(this.ta);
      const pl = parseFloat(cs.paddingLeft), pt = parseFloat(cs.paddingTop);
      const v = this.ta.value;
      let html = '';
      this.matches.slice(0, 600).forEach(([a, b]) => {
        const line = v.slice(0, a).split('\n').length - 1;
        const col = a - (v.lastIndexOf('\n', a - 1) + 1);
        html += `<span style="left:${pl + col * cw}px;top:${pt + line * lh}px;width:${Math.max(2, (b - a) * cw)}px;height:${lh}px"></span>`;
      });
      this.marks.innerHTML = html;
    }

    findNext(dir) {
      if (!this.findBar || this.findBar.classList.contains('hidden')) { this.openFind(false); return; }
      if (!this.matches || !this.matches.length) return;
      const p = dir > 0 ? this.ta.selectionEnd : this.ta.selectionStart;
      let m = dir > 0 ? this.matches.find(x => x[0] >= p) : [...this.matches].reverse().find(x => x[1] <= p);
      if (!m) m = dir > 0 ? this.matches[0] : this.matches[this.matches.length - 1];
      this.ta.setSelectionRange(m[0], m[1]);
      this.ensureCaretVisible();
      this.updateCurLine();
      this.fCount.textContent = `${this.curMatchIndex() + 1}/${this.matches.length}`;
    }

    replaceOne() {
      if (!this.matches || !this.matches.length) return;
      if (this.curMatchIndex() < 0) { this.findNext(1); return; }
      const [a, b] = [this.ta.selectionStart, this.ta.selectionEnd];
      const re = this.findRegex();
      const txt = this.fRegex.classList.contains('on') ? this.ta.value.slice(a, b).replace(new RegExp(re.source, re.flags.replace('g', '')), this.rInput.value) : this.rInput.value;
      this.insert(txt, a, b);
      this.findAll();
      this.findNext(1);
    }

    replaceAll() {
      const re = this.findRegex();
      if (!re) return;
      const v = this.ta.value;
      const n = (v.match(re) || []).length;
      if (!n) return;
      const out = this.fRegex.classList.contains('on') ? v.replace(re, this.rInput.value) : v.replace(re, () => this.rInput.value);
      this.insert(out, 0, v.length);
      this.findAll();
      CC.bus.emit('status', CC.t('find.replaced', { n }));
    }

    /* ---------- Przejdź do deklaracji (Ctrl+B / Ctrl+klik) ---------- */
    gotoDecl() {
      const v = this.ta.value;
      const { word, start } = this.wordAt(this.ta.selectionStart);
      if (!word) return;
      const before = v.slice(Math.max(0, start - 40), start);
      const go = (path, idx, text) => { const pre = text.slice(0, idx); const line = pre.split('\n').length; const col = idx - pre.lastIndexOf('\n'); CC.tabs.goto(path, line, col); CC.bus.emit('status', CC.t('status.declaration', { name: word })); return true; };
      const snake = word.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase();
      // zasoby
      const rm = /R\.(id|string|layout|color|drawable|array|dimen|mipmap)\.$/.exec(before);
      const isBinding = /binding\.$/.test(before);
      if (rm || isBinding) {
        const kind = rm ? rm[1] : 'id';
        if (kind === 'layout') { const pth = CC.project.layoutPath(word); if (CC.project.exists(pth)) { CC.tabs.goto(pth, 1, 1); return; } }
        for (const pth of CC.project.paths()) {
          const text = CC.project.get(pth);
          if (typeof text !== 'string' || !pth.endsWith('.xml')) continue;
          let re;
          if (kind === 'id') re = new RegExp(`android:id="@\\+id/(${word}|${snake})"`);
          else if (/string|color|array|dimen/.test(kind)) re = new RegExp(`<(?:string|color|string-array|array|integer-array|dimen)[^>]*name="${word}"`);
          else { const fp = CC.project.paths().find(x => new RegExp(`/res/${kind}[\\w-]*/${word}\\.`).test(x)); if (fp) { CC.tabs.goto(fp, 1, 1); return; } continue; }
          const m = re.exec(text);
          if (m && go(pth, m.index, text)) return;
        }
      }
      // deklaracje w Kotlinie: bieżący plik, potem pozostałe
      const declRe = new RegExp(`\\b(?:val|var|fun|class|object|interface|typealias)\\s+(?:<[^>]*>\\s*)?(?:[\\w.]+\\.)?${word}\\b|\\b(?:val|var)?\\s*${word}\\s*:\\s*[A-Z]`);
      const mine = declRe.exec(v);
      if (mine && mine.index !== start - (mine[0].length - word.length) && Math.abs(mine.index - start) > word.length) { const idx = v.indexOf(word, mine.index); this.revealPos(idx, word.length); CC.bus.emit('status', CC.t('status.declaration', { name: word })); return; }
      for (const pth of CC.project.paths().filter(x => x.endsWith('.kt') && x !== this.path)) {
        const text = CC.project.get(pth);
        const m = declRe.exec(text);
        if (m) { go(pth, text.indexOf(word, m.index), text); return; }
      }
      const doc = CC.androidApi.API[word];
      if (doc) { CC.bus.emit('status', `${word} — ${doc.pkg} (Android SDK)`); return; }
      CC.bus.emit('status', CC.t('status.noDeclaration', { name: word }));
    }

    revealPos(idx, len) {
      this.ta.focus();
      this.ta.setSelectionRange(idx, idx + (len || 0));
      this.ensureCaretVisible();
      this.updateCurLine();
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

  /** Rozmiar czcionki edytora (Ctrl+kółko, Ctrl+/-, menu Widok) i podpowiedzi „w tle”. */
  CC.editorFont = {
    size: CC.util.store.get('cc.editor.fontSize', 13),
    ghost: CC.util.store.get('cc.editor.ghost', true),
    apply() {
      const r = document.documentElement.style;
      r.setProperty('--ce-fs', this.size + 'px');
      r.setProperty('--ce-lh', Math.round(this.size * 1.54) + 'px');
    },
    set(px) {
      this.size = Math.max(9, Math.min(28, Math.round(px)));
      CC.util.store.set('cc.editor.fontSize', this.size);
      this.apply();
      CC.bus.emit('editor:font', this.size);
      CC.bus.emit('status', CC.t('status.fontSize', { n: this.size }));
    },
    setGhost(v) { this.ghost = !!v; CC.util.store.set('cc.editor.ghost', this.ghost); }
  };
  CC.editorFont.apply();
})();
