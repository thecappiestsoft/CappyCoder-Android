/*
 * emulator/kotlinParser.js – lekser i parser podzbioru języka Kotlin używanego w aktywnościach Androida.
 * Obsługuje: klasy, funkcje, właściwości, lambdy (także z parametrami i 'it'), wyrażenia obiektowe (object : X {}),
 * if/when/for/while/do/try jako instrukcje i wyrażenia, szablony stringów, ?., ?:, !!, ::class, zakresy, wywołania generyczne.
 * Wynik: AST w postaci zwykłych obiektów { k: 'Rodzaj', ... , line }.
 */
(function () {
  'use strict';
  const CC = window.CC;

  class KSyntaxError extends Error {
    constructor(msg, line) { super(msg); this.line = line; this.kotlin = true; }
  }

  /* ---------- Lekser ---------- */
  const OPS = ['..<', '===', '!==', '?.', '?:', '!!', '::', '->', '==', '!=', '<=', '>=', '&&', '||', '++', '--', '+=', '-=', '*=', '/=', '%=', '..',
    '+', '-', '*', '/', '%', '=', '<', '>', '!', '.', ',', ':', ';', '(', ')', '[', ']', '{', '}', '?', '@', '_'];

  function lex(src) {
    const toks = [];
    let i = 0, line = 1;
    const n = src.length;
    const push = (t, v, extra) => toks.push(Object.assign({ t, v, line }, extra));
    while (i < n) {
      const c = src[i];
      if (c === '\n') { push('nl', '\n'); line++; i++; continue; }
      if (c === ' ' || c === '\t' || c === '\r') { i++; continue; }
      if (c === '/' && src[i + 1] === '/') { while (i < n && src[i] !== '\n') i++; continue; }
      if (c === '/' && src[i + 1] === '*') {
        const e = src.indexOf('*/', i + 2);
        const end = e < 0 ? n : e + 2;
        line += (src.slice(i, end).match(/\n/g) || []).length;
        i = end; continue;
      }
      if (c === '"') {
        const raw = src.startsWith('"""', i);
        const startLine = line;
        let j = i + (raw ? 3 : 1);
        const parts = [];
        let buf = '';
        while (j < n) {
          if (raw ? src.startsWith('"""', j) : src[j] === '"') break;
          const ch = src[j];
          if (!raw && ch === '\n') throw new KSyntaxError('Unterminated string', line);
          if (ch === '\n') line++;
          if (!raw && ch === '\\') {
            const e = src[j + 1];
            const map = { n: '\n', t: '\t', r: '\r', b: '\b', '"': '"', "'": "'", '\\': '\\', $: '$' };
            if (e === 'u') { buf += String.fromCharCode(parseInt(src.substr(j + 2, 4), 16)); j += 6; continue; }
            buf += map[e] ?? e; j += 2; continue;
          }
          if (ch === '$' && src[j + 1] === '{') {
            if (buf) { parts.push(buf); buf = ''; }
            let depth = 1, k = j + 2;
            while (k < n && depth) { if (src[k] === '{') depth++; else if (src[k] === '}') depth--; k++; }
            parts.push({ expr: src.slice(j + 2, k - 1) });
            j = k; continue;
          }
          if (ch === '$' && /[A-Za-z_]/.test(src[j + 1] || '')) {
            if (buf) { parts.push(buf); buf = ''; }
            let k = j + 1;
            while (k < n && /\w/.test(src[k])) k++;
            parts.push({ expr: src.slice(j + 1, k) });
            j = k; continue;
          }
          buf += ch; j++;
        }
        if (j >= n) throw new KSyntaxError('Unterminated string', startLine);
        if (buf) parts.push(buf);
        i = j + (raw ? 3 : 1);
        toks.push({ t: 'str', parts, line: startLine });
        continue;
      }
      if (c === "'") {
        let j = i + 1, v = '';
        if (src[j] === '\\') { const e = src[j + 1]; v = { n: '\n', t: '\t', "'": "'", '\\': '\\' }[e] ?? e; j += 2; }
        else { v = src[j]; j++; }
        if (src[j] !== "'") throw new KSyntaxError('Bad char literal', line);
        push('char', v);
        i = j + 1; continue;
      }
      if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(src[i + 1] || '') && toks.length && toks[toks.length - 1].v !== '.')) {
        const m = /^(0[xX][0-9a-fA-F_]+|0[bB][01_]+|\d[\d_]*(?:\.\d[\d_]*)?(?:[eE][+-]?\d+)?|\.\d+(?:[eE][+-]?\d+)?)([fFdDlLuU]*)/.exec(src.slice(i));
        // nie traktuj "1..5" jako 1. 5
        let text = m[1];
        if (/\.$/.test(text) || (src[i + text.length] === '.' && src[i + text.length + 1] === '.')) text = text.replace(/\.\d*$/, '');
        const dotRange = /^\d[\d_]*\.\./.test(src.slice(i));
        if (dotRange) text = /^\d[\d_]*/.exec(src.slice(i))[0];
        const suf = dotRange ? '' : m[2];
        const clean = text.replace(/_/g, '');
        let val;
        let isFloat = false;
        if (/^0[xX]/.test(clean)) val = parseInt(clean.slice(2), 16);
        else if (/^0[bB]/.test(clean)) val = parseInt(clean.slice(2), 2);
        else { val = parseFloat(clean); isFloat = /[.eE]/.test(clean) || /[fFdD]/.test(suf); }
        push('num', val, { float: isFloat, long: !isFloat && (/[lL]/.test(suf) || val > 2147483647) });
        i += text.length + suf.length;
        continue;
      }
      if (/[A-Za-z_]/.test(c) || c === '`') {
        let j = i;
        if (c === '`') { j = src.indexOf('`', i + 1); push('id', src.slice(i + 1, j)); i = j + 1; continue; }
        while (j < n && /\w/.test(src[j])) j++;
        push('id', src.slice(i, j));
        i = j; continue;
      }
      const op = OPS.find(o => src.startsWith(o, i));
      if (op) { push('op', op); i += op.length; continue; }
      throw new KSyntaxError(`Unexpected character '${c}'`, line);
    }
    push('eof', '');
    return toks;
  }

  /* ---------- Parser ---------- */
  const MODIFIERS = new Set(['private', 'public', 'protected', 'internal', 'override', 'open', 'abstract', 'final', 'lateinit', 'const', 'inline', 'suspend', 'data', 'sealed', 'inner', 'enum', 'operator', 'infix', 'tailrec', 'external', 'vararg', 'noinline', 'crossinline', 'reified', 'annotation', 'companion', 'value', 'actual', 'expect']);
  const NOT_INFIX = new Set(['in', 'is', 'as', 'else', 'if', 'when', 'try', 'catch', 'finally', 'val', 'var', 'fun', 'class', 'object', 'return', 'throw', 'break', 'continue', 'for', 'while', 'do', 'get', 'set', 'by', 'where', 'import', 'package', 'override', 'private', 'public', 'protected', 'internal']);
  const INFIX_FUNS = new Set(['until', 'downTo', 'step', 'to', 'and', 'or', 'xor', 'shl', 'shr', 'ushr']);

  class Parser {
    constructor(src) { this.toks = lex(src); this.p = 0; }

    peek(o = 0) { return this.toks[Math.min(this.p + o, this.toks.length - 1)]; }
    next() { return this.toks[this.p++]; }
    is(v, o = 0) { const t = this.peek(o); return (t.t === 'op' || t.t === 'id') && t.v === v; }
    isOp(v, o = 0) { const t = this.peek(o); return t.t === 'op' && t.v === v; }
    skipNl() { while (this.peek().t === 'nl' || this.isOp(';')) this.p++; }
    /** Następny znaczący token (pomijając nowe linie) */
    peekSig() { let k = this.p; while (this.toks[k].t === 'nl') k++; return this.toks[k]; }
    sigIsOp(v) { const t = this.peekSig(); return t.t === 'op' && t.v === v; }
    eat(v) {
      const t = this.peek();
      if ((t.t === 'op' || t.t === 'id') && t.v === v) { this.p++; return t; }
      throw new KSyntaxError(`Expecting '${v}' but found '${t.t === 'eof' ? 'end of file' : (t.v ?? t.t)}'`, t.line);
    }
    eatSig(v) { this.skipNl(); return this.eat(v); }
    ident() {
      const t = this.peek();
      if (t.t === 'id' || (t.t === 'op' && t.v === '_')) { this.p++; return t.v; }
      throw new KSyntaxError(`Expecting identifier but found '${t.v ?? t.t}'`, t.line);
    }

    /* ----- Plik ----- */
    parseFile() {
      const file = { classes: [], funs: [], props: [] };
      this.skipNl();
      while (this.peek().t !== 'eof') {
        this.skipAnnotations();
        const mods = this.modifiers();
        if (this.is('package') || this.is('import')) { while (this.peek().t !== 'nl' && this.peek().t !== 'eof') this.p++; }
        else if (this.is('class') || this.is('object') || this.is('interface')) file.classes.push(this.classDecl(mods));
        else if (this.is('fun')) file.funs.push(this.funDecl(mods));
        else if (this.is('val') || this.is('var')) file.props.push(this.propDecl(mods));
        else if (this.is('typealias')) { while (this.peek().t !== 'nl' && this.peek().t !== 'eof') this.p++; }
        else { const t = this.peek(); throw new KSyntaxError(`Unexpected '${t.v}' at top level`, t.line); }
        this.skipNl();
      }
      return file;
    }

    skipAnnotations() {
      while (this.isOp('@')) {
        this.p++;
        this.ident();
        while (this.isOp('.') || this.isOp(':')) { this.p++; this.ident(); }
        if (this.isOp('(')) this.skipBalanced('(', ')');
        this.skipNl();
      }
    }

    modifiers() {
      const mods = new Set();
      for (;;) {
        this.skipAnnotations();
        const t = this.peek();
        if (t.t === 'id' && MODIFIERS.has(t.v) && !(t.v === 'data' && this.peek(1).t === 'op') && !(['value', 'data', 'enum', 'companion', 'inner', 'open', 'sealed'].includes(t.v) && this.peek(1).t !== 'id')) { mods.add(t.v); this.p++; this.skipNl(); }
        else break;
      }
      return mods;
    }

    skipBalanced(open, close) {
      let depth = 0;
      do {
        const t = this.next();
        if (t.t === 'eof') throw new KSyntaxError(`Missing '${close}'`, t.line);
        if (t.t === 'op' && t.v === open) depth++;
        else if (t.t === 'op' && t.v === close) depth--;
      } while (depth > 0);
    }

    /** Pomija deklarację typu (np. ": List<String>?" lub "(Int) -> Unit"). */
    skipType() {
      if (this.isOp('(')) { this.skipBalanced('(', ')'); if (this.isOp('->')) { this.p++; this.skipType(); } }
      else {
        this.ident();
        while (this.isOp('.')) { this.p++; this.ident(); }
        if (this.isOp('<')) this.skipBalanced('<', '>');
      }
      while (this.isOp('?')) this.p++;
    }

    typeName() {
      const start = this.p;
      this.skipType();
      return this.toks.slice(start, this.p).map(t => t.v).join('');
    }

    classDecl(mods) {
      const kind = this.next().v; // class | object | interface
      const line = this.peek().line;
      const name = this.isOp(':') || this.isOp('{') ? null : this.ident();
      if (this.isOp('<')) this.skipBalanced('<', '>');
      const ctorParams = [];
      if (this.is('constructor')) this.p++;
      if (this.isOp('(')) {
        this.eat('(');
        this.skipNl();
        while (!this.isOp(')')) {
          this.skipAnnotations();
          const pm = this.modifiers();
          let isProp = false;
          if (this.is('val') || this.is('var')) { this.p++; isProp = true; }
          const pn = this.ident();
          this.eat(':');
          this.skipType();
          let def = null;
          if (this.isOp('=')) { this.p++; def = this.expr(); }
          ctorParams.push({ name: pn, isProp, def, mods: pm });
          this.skipNl();
          if (this.isOp(',')) { this.p++; this.skipNl(); }
        }
        this.eat(')');
      }
      let superName = null;
      let superArgs = [];
      const supers = [];
      if (this.sigIsOp(':')) {
        this.skipNl(); this.eat(':'); this.skipNl();
        for (;;) {
          const sn = this.typeName();
          supers.push(sn);
          if (!superName) superName = sn;
          if (this.isOp('(')) { const a = this.callArgs(); if (supers.length === 1) superArgs = a; }
          if (this.isOp(',')) { this.p++; this.skipNl(); continue; }
          break;
        }
      }
      const isEnum = mods.has('enum');
      const body = this.sigIsOp('{') ? this.classBody(isEnum) : { props: [], funs: [], inits: [], companion: null, classes: [], entries: [] };
      return { k: 'Class', kind, name, mods, superName, supers, superArgs, ctorParams, ...body, line };
    }

    classBody(isEnum) {
      this.eatSig('{');
      const out = { props: [], funs: [], inits: [], companion: null, classes: [], entries: [] };
      this.skipNl();
      if (isEnum) {
        // wpisy enum: A, B("x"), C { override fun … } ;
        while (this.peek().t === 'id' && !MODIFIERS.has(this.peek().v) && !['fun', 'val', 'var', 'init', 'companion'].includes(this.peek().v)) {
          this.skipAnnotations();
          const line = this.peek().line;
          const name = this.ident();
          const args = this.isOp('(') ? this.callArgs() : [];
          let body = null;
          if (this.isOp('{')) body = this.classBody(false);
          out.entries.push({ name, args, body, line });
          this.skipNl();
          if (this.isOp(',')) { this.p++; this.skipNl(); continue; }
          break;
        }
        if (this.isOp(';')) this.p++;
        this.skipNl();
      }
      while (!this.isOp('}')) {
        const mods = this.modifiers();
        if (this.is('val') || this.is('var')) out.props.push(this.propDecl(mods));
        else if (this.is('fun')) out.funs.push(this.funDecl(mods));
        else if (this.is('init')) { this.p++; out.inits.push(this.block()); }
        else if (this.is('object') && mods.has('companion')) { const c = this.classDecl(mods); out.companion = c; }
        else if (this.is('class') || this.is('object') || this.is('interface')) out.classes.push(this.classDecl(mods));
        else if (this.is('constructor')) { this.p++; this.skipBalanced('(', ')'); if (this.sigIsOp(':')) { this.skipNl(); this.p++; this.ident(); this.skipBalanced('(', ')'); } if (this.sigIsOp('{')) this.block(); }
        else { const t = this.peek(); throw new KSyntaxError(`Unexpected '${t.v ?? t.t}' in class body`, t.line); }
        this.skipNl();
      }
      this.eat('}');
      return out;
    }

    propDecl(mods) {
      const kw = this.next().v;
      const line = this.peek().line;
      if (this.isOp('<')) this.skipBalanced('<', '>');
      let name = this.ident();
      let receiver = null;
      // rozszerzenie: val String.x
      for (;;) {
        if (this.isOp('<') && receiver === null && /^[A-Z]/.test(name)) { this.skipBalanced('<', '>'); continue; }
        if (this.isOp('?') && this.isOp('.', 1)) { this.p++; continue; }
        if (this.isOp('.')) { this.p++; receiver = name; name = this.ident(); continue; }
        break;
      }
      let type = null;
      if (this.isOp(':')) { this.p++; type = this.typeName(); }
      let init = null, delegate = null;
      if (this.isOp('=')) { this.p++; this.skipNl(); init = this.expr(); }
      else if (this.is('by')) { this.p++; delegate = this.expr(); }
      // getter/setter (w dowolnej kolejności)
      let getter = null, setter = null;
      for (let round = 0; round < 2; round++) {
        const save = this.p;
        this.skipNl();
        this.modifiers();
        if (this.is('get') && this.isOp('(', 1)) {
          this.p++; this.eat('('); this.eat(')');
          if (this.isOp(':')) { this.p++; this.skipType(); }
          if (this.isOp('=')) { this.p++; this.skipNl(); getter = { k: 'Block', body: [{ k: 'Return', value: this.expr() }] }; }
          else getter = this.block();
        } else if (this.is('set') && this.isOp('(', 1)) {
          this.p++; this.eat('(');
          const pname = this.ident();
          if (this.isOp(':')) { this.p++; this.skipType(); }
          this.eat(')');
          let body;
          if (this.isOp('=')) { this.p++; this.skipNl(); body = { k: 'Block', body: [{ k: 'ExprStmt', expr: this.expr() }] }; }
          else body = this.block();
          setter = { param: pname, body };
        } else if (this.is('private') || this.is('get') || this.is('set')) {
          // "private set" bez ciała
          if (this.is('set') || this.is('get')) { this.p++; continue; }
          this.p = save; break;
        } else { this.p = save; break; }
      }
      return { k: 'Prop', mutable: kw === 'var', name, type, init, delegate, getter, setter, receiver, mods, line };
    }

    funDecl(mods) {
      this.eat('fun');
      const line = this.peek().line;
      if (this.isOp('<')) this.skipBalanced('<', '>');
      let name = this.ident();
      let receiver = null, receiverNullable = false;
      for (;;) {
        if (this.isOp('<')) { this.skipBalanced('<', '>'); continue; }
        if (this.isOp('?') && this.isOp('.', 1)) { this.p++; receiverNullable = true; continue; }
        if (this.isOp('.')) { this.p++; receiver = receiver && !receiverNullable ? receiver : name; receiver = name; name = this.ident(); continue; }
        break;
      }
      const params = this.paramList();
      let ret = null;
      if (this.isOp(':')) { this.p++; ret = this.typeName(); }
      let body;
      this.skipWhere();
      if (this.isOp('=')) { this.p++; this.skipNl(); body = { k: 'Block', body: [{ k: 'Return', value: this.expr(), line }] }; }
      else if (this.sigIsOp('{')) body = this.block();
      else body = { k: 'Block', body: [] };
      return { k: 'Fun', name, params, body, mods, receiver, receiverNullable, ret, line };
    }

    skipWhere() { if (this.is('where')) { while (!this.isOp('{') && !this.isOp('=')) this.p++; } }

    paramList() {
      this.eat('(');
      const params = [];
      this.skipNl();
      while (!this.isOp(')')) {
        const pmods = this.modifiers();
        const pn = this.ident();
        let type = null;
        if (this.isOp(':')) { this.p++; type = this.typeName(); }
        let def = null;
        if (this.isOp('=')) { this.p++; def = this.expr(); }
        params.push({ name: pn, type, def, vararg: pmods.has('vararg') });
        this.skipNl();
        if (this.isOp(',')) { this.p++; this.skipNl(); }
      }
      this.eat(')');
      return params;
    }

    /* ----- Instrukcje ----- */
    block() {
      const line = this.peekSig().line;
      this.eatSig('{');
      const body = this.statements('}');
      this.eat('}');
      return { k: 'Block', body, line };
    }

    statements(end) {
      const body = [];
      this.skipNl();
      while (!this.isOp(end) && this.peek().t !== 'eof') {
        body.push(this.statement());
        if (!this.isOp(end) && this.peek().t !== 'nl' && !this.isOp(';') && this.peek().t !== 'eof') {
          const t = this.peek();
          throw new KSyntaxError(`Unexpected '${t.v ?? t.t}'`, t.line);
        }
        this.skipNl();
      }
      return body;
    }

    statement() {
      const t = this.peek();
      const line = t.line;
      // etykieta pętli: outer@ for (...)
      if (t.t === 'id' && this.isOp('@', 1) && this.peek(2).t === 'id' && ['for', 'while', 'do'].includes(this.peek(2).v)) {
        this.p += 2;
        const st = this.statement();
        st.label = t.v;
        return st;
      }
      const mods = this.modifiers();
      if (this.is('val') || this.is('var')) {
        if (this.isOp('(', 1)) { // destrukturyzacja val (a, b) = pair
          this.p++; this.eat('(');
          const names = [];
          while (!this.isOp(')')) { names.push(this.ident()); if (this.isOp(':')) { this.p++; this.skipType(); } if (this.isOp(',')) this.p++; }
          this.eat(')'); this.eat('=');
          return { k: 'Destructure', names, value: this.expr(), line };
        }
        return this.propDecl(mods);
      }
      if (this.is('fun')) return this.funDecl(mods);
      if (this.is('class') || this.is('object') && this.peek(1).t === 'id' || this.is('interface')) return this.classDecl(mods);
      if (this.is('for')) return this.forStmt();
      if (this.is('while')) {
        this.p++; this.eat('('); this.skipNl(); const cond = this.expr(); this.skipNl(); this.eat(')');
        return { k: 'While', cond, body: this.body(), line };
      }
      if (this.is('do')) {
        this.p++; const body = this.body(); this.skipNl(); this.eat('while'); this.eat('('); const cond = this.expr(); this.eat(')');
        return { k: 'DoWhile', cond, body, line };
      }
      if (this.is('return')) {
        this.p++;
        if (this.isOp('@')) { this.p++; this.ident(); }
        const nt = this.peek();
        const value = (nt.t === 'nl' || nt.t === 'eof' || (nt.t === 'op' && (nt.v === '}' || nt.v === ';'))) ? null : this.expr();
        return { k: 'Return', value, line };
      }
      if (this.is('break')) { this.p++; let label = null; if (this.isOp('@')) { this.p++; label = this.ident(); } return { k: 'Break', label, line }; }
      if (this.is('continue')) { this.p++; let label = null; if (this.isOp('@')) { this.p++; label = this.ident(); } return { k: 'Continue', label, line }; }
      if (this.is('throw')) { this.p++; return { k: 'Throw', value: this.expr(), line }; }

      const e = this.expr();
      const op = this.peek();
      if (op.t === 'op' && ['=', '+=', '-=', '*=', '/=', '%='].includes(op.v)) {
        this.p++; this.skipNl();
        return { k: 'Assign', target: e, op: op.v, value: this.expr(), line };
      }
      return { k: 'ExprStmt', expr: e, line };
    }

    /** Ciało pętli/if: blok albo pojedyncza instrukcja. */
    body() {
      if (this.sigIsOp('{')) return this.block();
      this.skipNl();
      return { k: 'Block', body: [this.statement()] };
    }

    forStmt() {
      const line = this.peek().line;
      this.eat('for'); this.eat('(');
      let names;
      if (this.isOp('(')) {
        this.p++; names = [];
        while (!this.isOp(')')) { names.push(this.ident()); if (this.isOp(':')) { this.p++; this.skipType(); } if (this.isOp(',')) this.p++; }
        this.eat(')');
      } else { names = [this.ident()]; if (this.isOp(':')) { this.p++; this.skipType(); } }
      this.eat('in');
      const iter = this.expr();
      this.eat(')');
      return { k: 'For', names, iter, body: this.body(), line };
    }

    /* ----- Wyrażenia ----- */
    expr() { return this.disjunction(); }

    binLoop(next, ops, allowNl = true) {
      let left = next.call(this);
      for (;;) {
        let t = this.peek();
        if (allowNl && t.t === 'nl') { const s = this.peekSig(); if (s.t === 'op' && ops.includes(s.v) && (s.v === '&&' || s.v === '||' || s.v === '?:')) { this.skipNl(); t = this.peek(); } }
        if (t.t === 'op' && ops.includes(t.v)) {
          this.p++; this.skipNl();
          const right = next.call(this);
          left = { k: 'Bin', op: t.v, left, right, line: t.line };
        } else return left;
      }
    }

    disjunction() { return this.binLoop(this.conjunction, ['||']); }
    conjunction() { return this.binLoop(this.equality, ['&&']); }
    equality() { return this.binLoop(this.comparison, ['==', '!=', '===', '!==']); }
    comparison() { return this.binLoop(this.namedCheck, ['<', '>', '<=', '>=']); }

    namedCheck() {
      let left = this.elvis();
      for (;;) {
        const t = this.peek();
        if (t.t === 'id' && (t.v === 'in' || t.v === 'is')) {
          this.p++;
          if (t.v === 'is') left = { k: 'Is', value: left, type: this.typeName(), neg: false, line: t.line };
          else left = { k: 'In', value: left, range: this.elvis(), neg: false, line: t.line };
        } else if (t.t === 'op' && t.v === '!' && this.peek(1).t === 'id' && (this.peek(1).v === 'in' || this.peek(1).v === 'is')) {
          this.p++; const kw = this.next().v;
          if (kw === 'is') left = { k: 'Is', value: left, type: this.typeName(), neg: true, line: t.line };
          else left = { k: 'In', value: left, range: this.elvis(), neg: true, line: t.line };
        } else return left;
      }
    }

    elvis() { return this.binLoop(this.infixCall, ['?:']); }

    infixCall() {
      let left = this.range();
      for (;;) {
        const t = this.peek();
        if (t.t === 'id' && (INFIX_FUNS.has(t.v) || this.genericInfix(t))) {
          this.p++; this.skipNl();
          const right = this.range();
          left = { k: 'Infix', name: t.v, left, right, line: t.line };
        } else return left;
      }
    }

    /** Wywołanie infix funkcji użytkownika: a union b, 2 pow 3 */
    genericInfix(t) {
      if (NOT_INFIX.has(t.v)) return false;
      const n = this.peek(1);
      if (n.line !== t.line) return false;
      return n.t === 'id' || n.t === 'num' || n.t === 'str' || n.t === 'char' || (n.t === 'op' && (n.v === '(' || n.v === '-' || n.v === '!'));
    }

    range() { return this.binLoop(this.additive, ['..', '..<'], false); }
    additive() { return this.binLoop(this.multiplicative, ['+', '-'], false); }
    multiplicative() { return this.binLoop(this.asExpr, ['*', '/', '%'], false); }

    asExpr() {
      let e = this.prefix();
      while (this.is('as')) {
        this.p++;
        const safe = this.isOp('?') ? (this.p++, true) : false;
        e = { k: 'As', value: e, type: this.typeName(), safe };
      }
      return e;
    }

    prefix() {
      const t = this.peek();
      if (t.t === 'op' && ['-', '+', '!', '++', '--'].includes(t.v)) {
        this.p++;
        const operand = this.prefix();
        if (t.v === '++' || t.v === '--') return { k: 'IncDec', op: t.v, target: operand, prefix: true, line: t.line };
        return { k: 'Unary', op: t.v, value: operand, line: t.line };
      }
      if (t.t === 'id' && this.isOp('@', 1) && this.peek(2).v === '{') { this.p += 2; } // etykieta lambdy label@{
      return this.postfix(this.primary());
    }

    postfix(e) {
      for (;;) {
        const t = this.peek();
        if (t.t === 'nl') {
          // kontynuacja łańcucha w nowej linii: .metoda() / ?.metoda()
          const s = this.peekSig();
          if (s.t === 'op' && (s.v === '.' || s.v === '?.')) { this.skipNl(); continue; }
          return e;
        }
        if (t.t !== 'op') return e;
        if (t.v === '.' || t.v === '?.') {
          this.p++; this.skipNl();
          const name = this.ident();
          const targs = this.tryTypeArgs();
          e = { k: 'Member', obj: e, name, safe: t.v === '?.', line: t.line, targs };
          continue;
        }
        if (t.v === '!!') { this.p++; e = { k: 'NotNull', value: e, line: t.line }; continue; }
        if (t.v === '++' || t.v === '--') { this.p++; e = { k: 'IncDec', op: t.v, target: e, prefix: false, line: t.line }; continue; }
        if (t.v === '(') { const args = this.callArgs(); e = { k: 'Call', callee: e, args, line: t.line }; if (this.isOp('{')) e.args.push({ value: this.lambda() }); continue; }
        if (t.v === '{' && this.lambdaAllowed(e)) { e = { k: 'Call', callee: e, args: [{ value: this.lambda() }], line: t.line }; continue; }
        if (t.v === '[') { this.p++; this.skipNl(); const idx = this.expr(); this.skipNl(); this.eat(']'); e = { k: 'Index', obj: e, index: idx, line: t.line }; continue; }
        if (t.v === '::') {
          this.p++;
          const name = this.ident();
          e = name === 'class' ? { k: 'ClassRef', target: e, line: t.line } : { k: 'FunRef', target: e, name, line: t.line };
          continue;
        }
        return e;
      }
    }

    /** Lambda na końcu wywołania jest dozwolona po identyfikatorze/wywołaniu/członku. */
    lambdaAllowed(e) { return e.k === 'Name' || e.k === 'Member' || e.k === 'Call'; }

    tryTypeArgs() {
      if (!this.isOp('<')) return null;
      const save = this.p;
      try {
        this.p++;
        const args = [this.typeName()];
        while (this.isOp(',')) { this.p++; args.push(this.typeName()); }
        if (!this.isOp('>')) throw 0;
        this.p++;
        if (!this.isOp('(') && !this.isOp('::') && !this.isOp('{') && !this.isOp('.')) throw 0;
        return args;
      } catch { this.p = save; return null; }
    }

    callArgs() {
      this.eat('(');
      const args = [];
      this.skipNl();
      while (!this.isOp(')')) {
        let name = null;
        if (this.peek().t === 'id' && this.isOp('=', 1) && !this.isOp('==', 1)) { name = this.ident(); this.p++; }
        let spread = false;
        if (this.isOp('*')) { this.p++; spread = true; }
        args.push({ name, value: this.expr(), spread });
        this.skipNl();
        if (this.isOp(',')) { this.p++; this.skipNl(); } else if (!this.isOp(')')) { const t = this.peek(); throw new KSyntaxError(`Expecting ',' or ')' but found '${t.v ?? t.t}'`, t.line); }
      }
      this.eat(')');
      return args;
    }

    lambda() {
      const line = this.peek().line;
      this.eat('{');
      // parametry: { a, b -> ... } lub { _, isChecked -> ... } lub { (k, v) -> ... }
      const save = this.p;
      let params = null;
      try {
        this.skipNl();
        const ps = [];
        if (!this.isOp('->')) {
          for (;;) {
            if (this.isOp('(')) { this.p++; const sub = []; while (!this.isOp(')')) { sub.push(this.ident()); if (this.isOp(':')) { this.p++; this.skipType(); } if (this.isOp(',')) this.p++; } this.p++; ps.push({ destructure: sub }); }
            else { ps.push(this.ident()); if (this.isOp(':')) { this.p++; this.skipType(); } }
            if (this.isOp(',')) { this.p++; this.skipNl(); continue; }
            break;
          }
        }
        if (!this.isOp('->')) throw 0;
        this.p++;
        params = ps;
      } catch { this.p = save; params = null; }
      const body = this.statements('}');
      this.eat('}');
      return { k: 'Lambda', params, body: { k: 'Block', body }, line };
    }

    primary() {
      const t = this.peek();
      const line = t.line;
      if (t.t === 'num') { this.p++; return { k: 'Num', v: t.v, float: t.float, long: t.long, line }; }
      if (t.t === 'str') { this.p++; return { k: 'Str', parts: t.parts, line }; }
      if (t.t === 'char') { this.p++; return { k: 'Char', v: t.v, line }; }
      if (t.t === 'op' && t.v === '(') { this.p++; this.skipNl(); const e = this.expr(); this.skipNl(); this.eat(')'); return e; }
      if (t.t === 'op' && t.v === '{') return this.lambda();
      if (t.t === 'op' && t.v === '[') { // literał kolekcji (adnotacje) – rzadkie
        this.p++; const items = []; while (!this.isOp(']')) { items.push(this.expr()); if (this.isOp(',')) this.p++; } this.p++;
        return { k: 'ListLit', items, line };
      }
      if (t.t === 'op' && t.v === '::') { this.p++; const name = this.ident(); return { k: 'FunRef', target: null, name, line }; }
      if (t.t === 'op' && t.v === '_') { this.p++; return { k: 'Name', name: '_', line }; }
      if (t.t === 'id') {
        switch (t.v) {
          case 'true': this.p++; return { k: 'Lit', v: true, line };
          case 'false': this.p++; return { k: 'Lit', v: false, line };
          case 'null': this.p++; return { k: 'Lit', v: null, line };
          case 'this': this.p++; if (this.isOp('@')) { this.p++; this.ident(); } return { k: 'This', line };
          case 'super': this.p++; if (this.isOp('<')) this.skipBalanced('<', '>'); return { k: 'Super', line };
          case 'if': return this.ifExpr();
          case 'when': return this.whenExpr();
          case 'try': return this.tryExpr();
          case 'object': return this.objectExpr();
          case 'return': case 'throw': case 'break': case 'continue': {
            const st = this.statement();
            return { k: 'StmtExpr', stmt: st, line };
          }
        }
        this.p++;
        const targs = this.tryTypeArgs();
        return { k: 'Name', name: t.v, targs, line };
      }
      throw new KSyntaxError(`Expecting an expression but found '${t.t === 'eof' ? 'end of file' : (t.v ?? t.t)}'`, t.line);
    }

    ifExpr() {
      const line = this.peek().line;
      this.eat('if'); this.eat('('); this.skipNl();
      const cond = this.expr();
      this.skipNl(); this.eat(')');
      const then = this.branch();
      let els = null;
      const save = this.p;
      this.skipNl();
      if (this.is('else')) { this.p++; els = this.branch(); }
      else this.p = save;
      return { k: 'If', cond, then, els, line };
    }

    /** Gałąź if/when: blok lub pojedyncza instrukcja (wartość = ostatnie wyrażenie). */
    branch() {
      if (this.sigIsOp('{')) return this.block();
      this.skipNl();
      return { k: 'Block', body: [this.statement()] };
    }

    whenExpr() {
      const line = this.peek().line;
      this.eat('when');
      let subject = null, bind = null;
      if (this.isOp('(')) {
        this.p++; this.skipNl();
        if ((this.is('val')) && this.peek(1).t === 'id') { this.p++; bind = this.ident(); if (this.isOp(':')) { this.p++; this.skipType(); } this.eat('='); }
        subject = this.expr(); this.skipNl(); this.eat(')');
      }
      this.eatSig('{');
      const cases = [];
      this.skipNl();
      while (!this.isOp('}')) {
        const conds = [];
        let isElse = false;
        if (this.is('else')) { this.p++; isElse = true; }
        else {
          for (;;) {
            const ct = this.peek();
            if (ct.t === 'id' && (ct.v === 'in' || ct.v === 'is')) { this.p++; conds.push(ct.v === 'in' ? { in: this.expr() } : { is: this.typeName() }); }
            else if (ct.t === 'op' && ct.v === '!' && (this.peek(1).v === 'in' || this.peek(1).v === 'is')) { this.p++; const kw = this.next().v; conds.push(kw === 'in' ? { in: this.expr(), neg: true } : { is: this.typeName(), neg: true }); }
            else conds.push({ expr: this.expr() });
            this.skipNl();
            if (this.isOp(',')) { this.p++; this.skipNl(); continue; }
            break;
          }
        }
        this.skipNl();
        this.eat('->');
        const body = this.branch();
        cases.push({ conds, isElse, body });
        this.skipNl();
      }
      this.eat('}');
      return { k: 'When', subject, bind, cases, line };
    }

    tryExpr() {
      const line = this.peek().line;
      this.eat('try');
      const body = this.block();
      const catches = [];
      let fin = null;
      for (;;) {
        const save = this.p;
        this.skipNl();
        if (this.is('catch')) {
          this.p++; this.eat('(');
          const name = this.ident(); this.eat(':'); const type = this.typeName(); this.eat(')');
          catches.push({ name, type, body: this.block() });
        } else if (this.is('finally')) { this.p++; fin = this.block(); }
        else { this.p = save; break; }
      }
      return { k: 'Try', body, catches, fin, line };
    }

    objectExpr() {
      const line = this.peek().line;
      this.eat('object');
      const supers = [];
      let superArgs = [];
      if (this.isOp(':')) {
        this.p++; this.skipNl();
        for (;;) {
          supers.push(this.typeName());
          if (this.isOp('(')) { const a = this.callArgs(); if (supers.length === 1) superArgs = a; }
          if (this.isOp(',')) { this.p++; this.skipNl(); continue; }
          break;
        }
      }
      const body = this.classBody();
      return { k: 'ObjectExpr', supers, superArgs, ...body, line };
    }
  }

  CC.kotlin = CC.kotlin || {};
  CC.kotlin.KSyntaxError = KSyntaxError;
  CC.kotlin.lex = lex;
  CC.kotlin.parseFile = src => new Parser(src).parseFile();
  CC.kotlin.parseExpr = src => {
    const p = new Parser(src);
    p.skipNl();
    const e = p.expr();
    return e;
  };
})();
