/*
 * emulator/kotlinInterpreter.js – interpreter podzbioru Kotlina (na AST z kotlinParser.js).
 * Obiekty Androida (widoki, Toast, Intent...) dostarcza androidRuntime.js jako "obiekty hosta":
 *   { kGet(name), kSet(name, value), kCall(name, args, interp) } – zwracają NF, gdy nie obsługują nazwy.
 */
(function () {
  'use strict';
  const CC = window.CC;
  const NF = Symbol('notFound');

  /* ---------- Wartości ---------- */
  class KFloat { constructor(v) { this.v = v; } }
  /** Long – osobny typ, aby Int mógł się przepełniać jak w Kotlinie (32 bity). */
  class KLong { constructor(v) { this.v = Math.trunc(v); } }
  class KChar { constructor(c) { this.c = c; } toString() { return this.c; } }
  class RRef { constructor(type, name, android) { this.type = type; this.name = name; this.android = !!android; } }
  class KRange {
    constructor(from, to, step = 1, exclusive = false) { this.from = from; this.to = to; this.step = step; this.exclusive = exclusive; }
    *[Symbol.iterator]() {
      const end = this.exclusive ? this.to - Math.sign(this.step) : this.to;
      if (this.step > 0) for (let i = this.from; i <= end; i += this.step) yield i;
      else for (let i = this.from; i >= end; i += this.step) yield i;
    }
    has(v) { v = num(v); const lo = Math.min(this.from, this.exclusive ? this.to - 1 : this.to), hi = Math.max(this.from, this.exclusive ? this.to - 1 : this.to); return v >= lo && v <= hi; }
  }
  class KObject {
    constructor(cls, interp) { this.cls = cls; this.fields = new Map(); this.interp = interp; this.host = null; }
  }
  class KFn {
    constructor(params, body, closure, thisObj, opts) { Object.assign(this, { params, body, closure, thisObj }, opts || {}); }
  }

  /* ---------- Sygnały sterowania i wyjątki ---------- */
  class ReturnSignal { constructor(v) { this.value = v; } }
  class BreakSignal { constructor(l) { this.label = l || null; } }
  class ContinueSignal { constructor(l) { this.label = l || null; } }
  class KException extends Error {
    constructor(type, message, line) { super(message); this.type = type; this.kline = line; this.kotlinException = true; }
  }

  const num = v => (v instanceof KFloat || v instanceof KLong ? v.v : typeof v === 'number' ? v : v instanceof KChar ? v.c.charCodeAt(0) : Number(v));
  const isFloat = v => v instanceof KFloat;
  const mk = (v, f) => (f ? new KFloat(v) : v);
  const isLong = v => v instanceof KLong;
  const hasMod = (m, x) => !!m && (typeof m.has === 'function' ? m.has(x) : Array.isArray(m) && m.includes(x));
  const unL = a => (Array.isArray(a) ? a.map(x => (x instanceof KLong ? x.v : x)) : a);
  /** Int w Kotlinie ma 32 bity – przepełnienie zawija wartość (Int.MAX_VALUE + 1 == Int.MIN_VALUE). */
  const INT_MAX = 2147483647;
  const wrapInt = (r, a, b) => (Math.abs(a) <= INT_MAX + 1 && Math.abs(b) <= INT_MAX + 1 && (r > INT_MAX || r < -INT_MAX - 1) && Number.isInteger(r) ? (Number.isSafeInteger(r) ? r | 0 : Number(BigInt.asIntN(32, BigInt(Math.trunc(r))))) : r);
  /** Labelowane break/continue. */
  const loopSig = (s, label) => s instanceof BreakSignal || s instanceof ContinueSignal ? (!s.label || s.label === label) : false;

  function kStr(v) {
    if (v == null) return 'null';
    if (typeof v === 'string') return v;
    if (v instanceof KFloat) {
      if (!isFinite(v.v)) return v.v > 0 ? 'Infinity' : v.v < 0 ? '-Infinity' : 'NaN';
      return Number.isInteger(v.v) ? v.v.toFixed(1) : String(+v.v.toPrecision(15));
    }
    if (v instanceof KChar) return v.c;
    if (v instanceof KLong) return String(v.v);
    if (typeof v === 'number' || typeof v === 'boolean') return String(v);
    if (Array.isArray(v)) return '[' + v.map(kStr).join(', ') + ']';
    if (v instanceof Map) return '{' + [...v].map(([k, x]) => kStr(k) + '=' + kStr(x)).join(', ') + '}';
    if (v instanceof Set) return '[' + [...v].map(kStr).join(', ') + ']';
    if (v instanceof KRange) return `${v.from}${v.exclusive ? ' until ' : '..'}${v.to}`;
    if (v instanceof RRef) return String(2131230000 + hash(v.type + v.name) % 99999);
    if (v instanceof KPair) return `(${kStr(v.first)}, ${kStr(v.second)})`;
    if (v instanceof KObject) {
      if (v.enumName != null && !(v.cls.funs || []).some(f => f.name === 'toString')) return v.enumName;
      if (v.cls && v.cls.funs && v.cls.funs.some(f => f.name === 'toString' && !f.params.length)) return kStr(v.interp.callMethod(v, 'toString', [], 0));
      if (v.cls && v.cls.mods && v.cls.mods.has('data')) return `${v.cls.name}(${v.cls.ctorParams.filter(p => p.isProp).map(p => p.name + '=' + kStr(v.fields.get(p.name))).join(', ')})`;
      if (v.host && v.host.kToString) return v.host.kToString();
      return `${v.cls && v.cls.name || 'Object'}@${(hash(String(Math.random())) % 0xffffff).toString(16)}`;
    }
    if (v instanceof KFn) return '() -> Unit';
    if (v && v.kToString) return v.kToString();
    return String(v);
  }

  function hash(s) { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; }

  class KPair { constructor(a, b) { this.first = a; this.second = b; } }

  function keq(a, b) {
    if (a === b) return true;
    if (a == null || b == null) return false;
    if ((typeof a === 'number' || a instanceof KFloat || a instanceof KLong) && (typeof b === 'number' || b instanceof KFloat || b instanceof KLong)) return num(a) === num(b);
    if (a instanceof KObject && a.cls && (a.cls.funs || []).some(f => f.name === 'equals' && f.params.length === 1) && a.interp) return a.interp.callMethod(a, 'equals', [b]) === true;
    if (a instanceof KChar || b instanceof KChar) return String(a) === String(b);
    if (a instanceof RRef && b instanceof RRef) return a.type === b.type && a.name === b.name;
    if (a instanceof KPair && b instanceof KPair) return keq(a.first, b.first) && keq(a.second, b.second);
    if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => keq(x, b[i]));
    if (a instanceof KObject && b instanceof KObject && a.cls === b.cls && a.cls.mods && a.cls.mods.has('data')) {
      return a.cls.ctorParams.every(p => keq(a.fields.get(p.name), b.fields.get(p.name)));
    }
    if (a && a.kEquals) return a.kEquals(b);
    return false;
  }

  function truthy(v, line) {
    if (typeof v !== 'boolean') throw new KException('TypeError', 'Condition must be Boolean, got ' + kStr(v), line);
    return v;
  }

  /* ---------- Zakres zmiennych ---------- */
  class Scope {
    constructor(parent, thisObj) { this.parent = parent; this.vars = new Map(); this.thisObj = thisObj !== undefined ? thisObj : (parent ? parent.thisObj : null); }
    lookup(name) { for (let s = this; s; s = s.parent) if (s.vars.has(name)) return s; return null; }
    define(name, value, mutable = true) { this.vars.set(name, { value, mutable }); }
  }

  /* ---------- Formatowanie String.format ---------- */
  function kFormat(fmt, args) {
    let i = 0;
    return fmt.replace(/%(\d+\$)?([-0+ ,]*)(\d+)?(?:\.(\d+))?([dfsxXceb%n])/g, (m, pos, flags, width, prec, conv) => {
      if (conv === '%') return '%';
      if (conv === 'n') return '\n';
      const a = pos ? args[parseInt(pos, 10) - 1] : args[i++];
      let s;
      switch (conv) {
        case 'd': s = String(Math.trunc(num(a))); if (flags.includes(',')) s = Number(s).toLocaleString('en-US'); break;
        case 'f': s = num(a).toFixed(prec != null ? +prec : 6); break;
        case 'e': s = num(a).toExponential(prec != null ? +prec : 6); break;
        case 'x': s = (num(a) >>> 0).toString(16); break;
        case 'X': s = (num(a) >>> 0).toString(16).toUpperCase(); break;
        case 'c': s = kStr(a); break;
        case 'b': s = String(!!a); break;
        default: s = kStr(a);
      }
      if (width && s.length < +width) s = flags.includes('-') ? s.padEnd(+width) : (flags.includes('0') ? s.padStart(+width, '0') : s.padStart(+width));
      return s;
    });
  }

  /* =================================================================== */
  class Interpreter {
    constructor(runtime) {
      this.rt = runtime;
      this.classes = new Map();
      this.topFuns = new Map();
      this.globals = new Scope(null, null);
      this.steps = 0;
      this.exprCache = new Map();
      this.extFuns = new Map();
      this.extProps = new Map();
      this.file = '';
    }

    /** Wczytuje wszystkie pliki .kt projektu. Zwraca listę błędów składni. */
    load(files) {
      const errors = [];
      for (const [path, src] of Object.entries(files)) {
        try {
          const ast = CC.kotlin.parseFile(src);
          const reg = (c, outer) => {
            c.file = path;
            c.outer = outer || null;
            (c.funs || []).forEach(f => { f.owner = c; if (f.receiver) this.addExt(f); });
            (c.props || []).forEach(p => { p.owner = c; });
            if (c.name) { if (!outer || !this.classes.has(c.name)) this.classes.set(c.name, c); if (outer) this.classes.set(outer.name + '.' + c.name, c); }
            (c.classes || []).forEach(n => reg(n, c));
            if (c.companion) (c.companion.classes || []).forEach(n => reg(n, c));
          };
          ast.classes.forEach(c => reg(c, null));
          ast.funs.forEach(f => { f.file = path; if (f.receiver) this.addExt(f); else this.topFuns.set(f.name, f); });
          ast.props.forEach(p => {
            this.file = path;
            if (p.receiver) { this.extProps.set(p.name, p); return; }
            try { this.globals.define(p.name, p.init ? this.eval(p.init, this.globals) : null, p.mutable); } catch (e) { /* zignoruj */ }
          });
        } catch (e) {
          errors.push({ path, line: e.line || 1, message: e.message });
        }
      }
      return errors;
    }

    addExt(f) { if (!this.extFuns.has(f.name)) this.extFuns.set(f.name, []); this.extFuns.get(f.name).push(f); }

    /** Funkcja rozszerzająca pasująca do odbiorcy. */
    findExt(obj, name, argc) {
      const list = this.extFuns.get(name);
      if (!list) return null;
      const ok = list.filter(f => /^[A-Z]$/.test(f.receiver) || f.receiver === 'Any' || this.isType(obj, f.receiver));
      return ok.find(f => f.params.length === argc) || ok[0] || null;
    }

    /** Hierarchia klas użytkownika (nadklasa + interfejsy). */
    superClasses(cls) {
      const out = [];
      const names = [...new Set([cls.superName, ...(cls.supers || [])].filter(Boolean))];
      for (const n of names) {
        const base = n.replace(/<.*$/, '');
        const c = this.classes.get(base) || this.classes.get(base.split('.').pop());
        if (c && c !== cls) out.push(c);
      }
      return out;
    }

    isExceptionClass(cls, depth = 0) {
      if (!cls || depth > 10) return false;
      const names = [cls.superName, ...(cls.supers || [])].filter(Boolean).map(n => n.replace(/<.*$/, ''));
      if (names.some(n => /(Exception|Throwable|Error)$/.test(n) && !this.classes.has(n))) return true;
      return this.superClasses(cls).some(c => this.isExceptionClass(c, depth + 1));
    }

    tick(line) {
      if (++this.steps > 3e6) throw new KException('ApplicationNotResponding', 'Simulation stopped: the main thread is busy for too long (infinite loop?)', line);
    }

    /* ---------- Klasy i obiekty ---------- */
    instantiate(cls, args, host, line, parentScope) {
      const obj = new KObject(cls, this);
      obj.host = typeof host === 'function' ? host(obj) : (host || null);
      if (parentScope) obj.outerScope = parentScope;
      const scope = new Scope(parentScope || this.globals, obj);
      // parametry konstruktora
      (cls.ctorParams || []).forEach((p, i) => {
        let v = i < args.length ? args[i] : (p.def ? this.eval(p.def, scope) : null);
        scope.define(p.name, v);
        if (p.isProp) obj.fields.set(p.name, v);
      });
      obj.ctorScope = scope;
      // nadklasy użytkownika: parametry konstruktora (open class A(val name: String)), pola i bloki init
      this.initSupers(cls, scope, obj, 0);
      for (const p of cls.props || []) {
        if (p.getter && !p.init) continue;
        this.file = cls.file || this.file;
        obj.fields.set(p.name, p.init ? this.eval(p.init, scope) : (p.delegate ? this.lazyDelegate(p, scope, obj) : undefined));
      }
      // wyjątek użytkownika: class MyEx(msg: String) : Exception(msg)
      if (this.isExceptionClass(cls)) {
        const a = (cls.superArgs || []).map(x => this.eval(x.value, scope));
        obj.excType = cls.name;
        obj.excMessage = a.length ? (a[0] == null ? null : kStr(a[0])) : null;
        if (!obj.host) obj.host = { kGet: n => (n === 'message' || n === 'localizedMessage' ? obj.excMessage : n === 'cause' ? null : NF), kSet: () => NF, kCall: n => (n === 'printStackTrace' ? (this.rt.log('W', 'System.err', `${cls.name}: ${obj.excMessage}`), undefined) : NF) };
      }
      for (const blk of cls.inits || []) this.execBlock(blk, new Scope(scope, obj));
      if (cls.companion) this.ensureCompanion(cls);
      return obj;
    }

    initSupers(cls, scope, obj, depth) {
      if (depth > 12) return;
      const base = (cls.superName || '').replace(/<.*$/, '');
      for (const sup of this.superClasses(cls)) {
        const supScope = new Scope(this.globals, obj);
        const isMain = sup.name === base || sup.name === base.split('.').pop();
        const a = isMain ? (cls.superArgs || []).map(x => this.eval(x.value, scope)) : [];
        (sup.ctorParams || []).forEach((p, i) => {
          const v = i < a.length ? a[i] : (p.def ? this.eval(p.def, supScope) : null);
          supScope.define(p.name, v);
          if (p.isProp && !obj.fields.has(p.name)) obj.fields.set(p.name, v);
        });
        this.initSupers(sup, supScope, obj, depth + 1);
        for (const p of sup.props || []) {
          if (p.getter && !p.init) continue;
          if (!obj.fields.has(p.name) && (cls.props || []).every(q => q.name !== p.name)) obj.fields.set(p.name, p.init ? this.eval(p.init, supScope) : undefined);
        }
        for (const blk of sup.inits || []) this.execBlock(blk, new Scope(supScope, obj));
      }
    }

    lazyDelegate(p, scope, owner) {
      // by lazy { ... }
      const d = p.delegate;
      if (d.k === 'Call' && d.callee.k === 'Name' && /^(viewModels|activityViewModels)$/.test(d.callee.name)) {
        // by viewModels() – jeden obiekt ViewModel na aktywność
        const cname = (d.callee.targs && d.callee.targs[0]) || (p.type || '').replace(/[?<].*$/, '');
        const cls = this.classes.get(cname);
        if (!cls) throw new KException('CompileError', `Unresolved reference: ${cname} (ViewModel)`, p.line);
        return this.rt.viewModel ? this.rt.viewModel(cls, this) : this.instantiate(cls, [], null);
      }
      if (d.k === 'Call' && d.callee.k === 'Name' && d.callee.name === 'lazy') {
        const fn = this.eval(d.args[d.args.length - 1].value, scope);
        return { lazyFn: fn, lazy: true };
      }
      return this.eval(d, scope);
    }

    ensureCompanion(cls) {
      if (cls.companionObj) return cls.companionObj;
      cls.companionObj = this.instantiate(cls.companion, [], null);
      return cls.companionObj;
    }

    findFun(cls, name, argc, depth = 0) {
      if (!cls || depth > 12) return null;
      const list = (cls.funs || []).filter(f => f.name === name && !f.receiver && f.body && (f.body.body || []).length + 1);
      const own = list.find(f => f.params.length === argc || f.params.some(p => p.vararg)) || list.find(f => f.params.filter(p => !p.def).length <= argc && f.params.length >= argc) || (argc < 0 ? list[0] : null) || list[0] || null;
      if (own) return own;
      for (const sup of this.superClasses(cls)) {
        const f = this.findFun(sup, name, argc, depth + 1);
        if (f) return f;
      }
      return null;
    }

    /** Właściwość (z getterem/setterem) w klasie lub nadklasach. */
    findProp(cls, name, depth = 0) {
      if (!cls || depth > 12) return null;
      const p = (cls.props || []).find(x => x.name === name);
      if (p) return p;
      for (const sup of this.superClasses(cls)) { const r = this.findProp(sup, name, depth + 1); if (r) return r; }
      return null;
    }

    getField(obj, name) {
      const prop = this.findProp(obj.cls, name);
      if (prop && prop.getter) {
        const sc = new Scope(obj.ctorScope || this.globals, obj);
        sc.define('field', obj.fields.get(name), true);
        return this.runFunctionBody(prop.getter, sc);
      }
      if (obj.fields.has(name)) {
        let v = obj.fields.get(name);
        if (v && v.lazy && v.lazyFn) { v = this.callFn(v.lazyFn, []); obj.fields.set(name, v); }
        return v;
      }
      return NF;
    }

    /** Zapis pola z uwzględnieniem własnego settera (set(value) { field = … }). */
    putField(obj, name, value) {
      const prop = this.findProp(obj.cls, name);
      if (prop && prop.setter) {
        const sc = new Scope(obj.ctorScope || this.globals, obj);
        sc.define('field', obj.fields.get(name), true);
        sc.define(prop.setter.param, value, false);
        this.runFunctionBody(prop.setter.body, sc);
        obj.fields.set(name, sc.vars.get('field').value);
        return;
      }
      if (prop && prop.type === 'Long' && typeof value === 'number') value = new KLong(value);
      obj.fields.set(name, value);
    }

    /* ---------- Funkcje ---------- */
    makeFn(decl, closure, thisObj) {
      return new KFn(decl.params, decl.body, closure, thisObj, { name: decl.name, decl, isLambda: false });
    }

    callFn(fn, args, line) {
      if (typeof fn === 'function') return fn(...args);
      if (!(fn instanceof KFn)) {
        if (fn && fn.host && fn.host.kInvoke) return fn.host.kInvoke(args);
        throw new KException('TypeError', 'Expression is not a function: ' + kStr(fn), line);
      }
      const scope = new Scope(fn.closure, fn.thisObj);
      if (fn.isLambda) {
        if (fn.params == null) scope.define('it', args[0], false);
        else fn.params.forEach((p, i) => {
          if (typeof p === 'object' && p.destructure) {
            const v = args[i];
            p.destructure.forEach((n, j) => scope.define(n, this.component(v, j), false));
          } else if (p !== '_') scope.define(p, args[i], false);
        });
        try {
          return this.execBlock(fn.body, scope, true);
        } catch (s) {
          if (s instanceof ReturnSignal) return s.value;
          throw s;
        }
      }
      fn.params.forEach((p, i) => {
        let v = args[i];
        if (p.vararg) v = args.slice(i, args.length - (fn.params.length - 1 - i));
        if (v === undefined && p.def) v = this.eval(p.def, scope);
        if (p.type === 'Long' && typeof v === 'number') v = new KLong(v);
        scope.define(p.name, v === undefined ? null : v);
      });
      if (fn.decl && fn.decl.receiver && fn.receiverValue !== undefined) scope.thisObj = fn.receiverValue;
      if (fn.decl && fn.decl.owner) scope.ownerCls = fn.decl.owner;
      this.depth = (this.depth || 0) + 1;
      try {
        if (this.depth > 2500) throw new KException('StackOverflowError', 'Stack overflow (too deep recursion)', fn.decl && fn.decl.line);
        return this.runFunctionBody(fn.body, scope);
      } catch (e) {
        if (e instanceof RangeError) throw new KException('StackOverflowError', 'Stack overflow (too deep recursion)', fn.decl && fn.decl.line);
        throw e;
      } finally { this.depth--; }
    }

    /** Wywołanie lambdy z odbiorcą (apply/run/with/edit { } ...). */
    callWithReceiver(fn, receiver, args) {
      if (!(fn instanceof KFn)) return this.callFn(fn, args || []);
      const f2 = new KFn(fn.params, fn.body, new Scope(fn.closure, receiver), receiver, { isLambda: fn.isLambda, name: fn.name, decl: fn.decl });
      return this.callFn(f2, args || []);
    }

    runFunctionBody(body, scope) {
      try {
        this.execBlock(body, scope);
        return undefined;
      } catch (s) {
        if (s instanceof ReturnSignal) return s.value;
        throw s;
      }
    }

    component(v, i) {
      if (v instanceof KPair) return i === 0 ? v.first : v.second;
      if (Array.isArray(v)) return v[i];
      if (v instanceof KObject && v.cls.ctorParams) return v.fields.get(v.cls.ctorParams[i].name);
      if (v && v.kComponent) return v.kComponent(i);
      return undefined;
    }

    /* ---------- Instrukcje ---------- */
    /** Wykonuje blok; gdy asValue – zwraca wartość ostatniego wyrażenia (lambdy, if/when jako wyrażenie). */
    execBlock(block, scope, asValue) {
      let last;
      const body = block.body || [];
      for (let i = 0; i < body.length; i++) {
        last = this.exec(body[i], scope);
      }
      return asValue ? last : undefined;
    }

    exec(st, scope) {
      this.tick(st.line);
      this.line = st.line || this.line;
      switch (st.k) {
        case 'ExprStmt': return this.eval(st.expr, scope);
        case 'Prop': {
          let v = st.init ? this.eval(st.init, scope) : (st.delegate ? this.eval(st.delegate, scope) : undefined);
          if (v && v.lazyFn) v = this.callFn(v.lazyFn, []);
          if (st.type === 'Long' && typeof v === 'number') v = new KLong(v);
          if ((st.type === 'Double' || st.type === 'Float') && typeof v === 'number') v = new KFloat(v);
          scope.define(st.name, v, st.mutable);
          return undefined;
        }
        case 'Destructure': {
          const v = this.eval(st.value, scope);
          st.names.forEach((n, i) => scope.define(n, this.component(v, i), false));
          return undefined;
        }
        case 'Fun': scope.define(st.name, this.makeFn(st, scope, scope.thisObj), false); return undefined;
        case 'Class': this.classes.set(st.name, st); return undefined;
        case 'Assign': this.assign(st, scope); return undefined;
        case 'Return': throw new ReturnSignal(st.value ? this.eval(st.value, scope) : undefined);
        case 'Break': throw new BreakSignal(st.label);
        case 'Continue': throw new ContinueSignal(st.label);
        case 'Throw': {
          const v = this.eval(st.value, scope);
          throw new KException(v && v.excType || 'RuntimeException', v && v.excMessage != null ? v.excMessage : kStr(v), st.line);
        }
        case 'While': {
          while (truthy(this.eval(st.cond, scope), st.line)) {
            try { this.execBlock(st.body, new Scope(scope)); } catch (s) { if (!loopSig(s, st.label)) throw s; if (s instanceof BreakSignal) break; continue; }
          }
          return undefined;
        }
        case 'DoWhile': {
          do {
            try { this.execBlock(st.body, new Scope(scope)); } catch (s) { if (!loopSig(s, st.label)) throw s; if (s instanceof BreakSignal) break; continue; }
          } while (truthy(this.eval(st.cond, scope), st.line));
          return undefined;
        }
        case 'For': {
          const it = this.iterable(this.eval(st.iter, scope), st.line);
          for (const v of it) {
            const s2 = new Scope(scope);
            if (st.names.length === 1) s2.define(st.names[0], v, false);
            else st.names.forEach((n, i) => s2.define(n, this.component(v, i), false));
            try { this.execBlock(st.body, s2); } catch (s) { if (!loopSig(s, st.label)) throw s; if (s instanceof BreakSignal) break; continue; }
          }
          return undefined;
        }
        default: return this.eval(st, scope);
      }
    }

    iterable(v, line) {
      if (v == null) throw new KException('NullPointerException', 'Cannot iterate over null', line);
      if (Array.isArray(v) || v instanceof KRange || v instanceof Set) return v;
      if (v instanceof Map) return [...v].map(([k, x]) => new KMapEntry(k, x));
      if (typeof v === 'string') return [...v].map(c => new KChar(c));
      if (v && v.kIterable) return v.kIterable();
      throw new KException('TypeError', 'Value is not iterable: ' + kStr(v), line);
    }

    assign(st, scope) {
      const t = st.target;
      let memo, hasMemo = false;
      const compute = old => {
        if (!hasMemo) { memo = this.eval(st.value, scope); hasMemo = true; }
        const v = memo;
        if (st.op === '=') return v;
        const op = st.op[0];
        if (Array.isArray(old) && op === '+') { if (Array.isArray(v)) old.push(...v); else old.push(v); return old; }
        if (Array.isArray(old) && op === '-') { const i = old.findIndex(x => keq(x, v)); if (i >= 0) old.splice(i, 1); return old; }
        return this.binary(op, old, v, st.line);
      };
      if (t.k === 'Name') {
        const s = scope.lookup(t.name);
        if (s) {
          const slot = s.vars.get(t.name);
          if (!slot.mutable && slot.value !== undefined) throw new KException('CompileError', `Val cannot be reassigned: ${t.name}`, st.line);
          slot.value = compute(st.op === '=' ? undefined : slot.value);
          return;
        }
        // pole obiektu this – szukaj od najbliższego odbiorcy na zewnątrz (np. object : X {} wewnątrz aktywności)
        const seen = new Set();
        for (let sc = scope; sc; sc = sc.parent) {
          const self = sc.thisObj;
          if (!self || seen.has(self)) continue;
          seen.add(self);
          if (self instanceof KObject) {
            const own = self.fields.has(t.name) || !!this.findProp(self.cls, t.name);
            if (own) { this.putField(self, t.name, compute(st.op === '=' ? undefined : this.getField(self, t.name))); return; }
            if (self.host && self.host.kSet) {
              const cur = st.op === '=' ? undefined : self.host.kGet(t.name);
              const v = compute(cur);
              if (self.host.kSet(t.name, v) !== NF) return;
            }
          } else if (self.kSet) {
            const v = compute(st.op === '=' ? undefined : self.kGet(t.name));
            if (self.kSet(t.name, v) !== NF) return;
          }
        }
        throw new KException('CompileError', `Unresolved reference: ${t.name}`, st.line);
      }
      if (t.k === 'Member') {
        const obj = this.eval(t.obj, scope);
        if (obj == null) { if (t.safe) return; throw new KException('NullPointerException', `Attempt to write property '${t.name}' on a null object reference`, st.line); }
        this.setMember(obj, t.name, compute(st.op === '=' ? undefined : this.getMember(obj, t.name, st.line)), st.line);
        return;
      }
      if (t.k === 'Index') {
        const obj = this.eval(t.obj, scope);
        const idx = this.eval(t.index, scope);
        const cur = st.op === '=' ? undefined : this.index(obj, idx, st.line);
        const v = compute(cur);
        if (Array.isArray(obj)) {
          const i = num(idx);
          if (i < 0 || i >= obj.length) throw new KException('IndexOutOfBoundsException', `Index ${i} out of bounds for length ${obj.length}`, st.line);
          obj[i] = v;
        } else if (obj instanceof Map) obj.set(this.mapKey(obj, idx), v);
        else if (obj && obj.kSetIndex) obj.kSetIndex(idx, v);
        else if (obj instanceof KObject && this.findFun(obj.cls, 'set', 2)) this.callMethod(obj, 'set', [idx, v], st.line);
        else throw new KException('TypeError', 'Cannot index ' + kStr(obj), st.line);
        return;
      }
      throw new KException('CompileError', 'Invalid assignment target', st.line);
    }

    mapKey(map, k) {
      for (const key of map.keys()) if (keq(key, k)) return key;
      return k;
    }

    /* ---------- Wyrażenia ---------- */
    eval(e, scope) {
      switch (e.k) {
        case 'Num': return e.float ? new KFloat(e.v) : e.long ? new KLong(e.v) : e.v;
        case 'Lit': return e.v;
        case 'Char': return new KChar(e.v);
        case 'Str': return e.parts.map(p => typeof p === 'string' ? p : kStr(this.evalTemplate(p.expr, scope, e.line))).join('');
        case 'This': return scope.thisObj;
        case 'Super': {
          let owner = null;
          for (let sc = scope; sc && !owner; sc = sc.parent) owner = sc.ownerCls || null;
          return { superOf: scope.thisObj, fromCls: owner || (scope.thisObj && scope.thisObj.cls) };
        }
        case 'Name': return this.lookupName(e, scope);
        case 'Member': {
          const obj = this.eval(e.obj, scope);
          if (obj == null) { if (e.safe) return null; throw new KException('NullPointerException', `Attempt to read property '${e.name}' on a null object reference`, e.line); }
          return this.getMember(obj, e.name, e.line);
        }
        case 'Call': return this.evalCall(e, scope);
        case 'Index': return this.index(this.eval(e.obj, scope), this.eval(e.index, scope), e.line);
        case 'Lambda': return new KFn(e.params, e.body, scope, scope.thisObj, { isLambda: true });
        case 'Unary': {
          const v = this.eval(e.value, scope);
          if (v instanceof KObject) {
            const on = e.op === '!' ? 'not' : e.op === '-' ? 'unaryMinus' : 'unaryPlus';
            if (this.findFun(v.cls, on, 0)) return this.callMethod(v, on, [], e.line);
          }
          if (e.op === '!') return !truthy(v, e.line);
          if (e.op === '-') return isLong(v) ? new KLong(-v.v) : mk(-num(v), isFloat(v));
          return v;
        }
        case 'IncDec': {
          const old = this.eval(e.target, scope);
          const nv = old instanceof KObject ? this.callMethod(old, e.op === '++' ? 'inc' : 'dec', [], e.line) : isLong(old) ? new KLong(old.v + (e.op === '++' ? 1 : -1)) : mk(wrapInt(num(old) + (e.op === '++' ? 1 : -1), num(old), 1), isFloat(old));
          this.assign({ target: e.target, op: '=', value: { k: 'Const', v: nv }, line: e.line }, scope);
          return e.prefix ? nv : old;
        }
        case 'Const': return e.v;
        case 'Bin': return this.evalBin(e, scope);
        case 'Infix': {
          const l = this.eval(e.left, scope), r = this.eval(e.right, scope);
          switch (e.name) {
            case 'until': return new KRange(num(l), num(r), 1, true);
            case 'downTo': return new KRange(num(l), num(r), -1);
            case 'step': return new KRange(l.from, l.to, Math.sign(l.step) * num(r), l.exclusive);
            case 'to': return new KPair(l, r);
            case 'and': return typeof l === 'boolean' ? l && r : num(l) & num(r);
            case 'or': return typeof l === 'boolean' ? l || r : num(l) | num(r);
            case 'xor': return typeof l === 'boolean' ? l !== r : num(l) ^ num(r);
            case 'shl': return num(l) << num(r);
            case 'shr': return num(l) >> num(r);
            case 'ushr': return num(l) >>> num(r);
          }
          // funkcja infix użytkownika (metoda lub rozszerzenie) albo metoda wbudowana (np. zip, union)
          return this.callMethod(l, e.name, [r], e.line);
        }
        case 'In': {
          const v = this.eval(e.value, scope), r = this.eval(e.range, scope);
          const res = this.contains(r, v, e.line);
          return e.neg ? !res : res;
        }
        case 'Is': {
          const v = this.eval(e.value, scope);
          const res = this.isType(v, e.type);
          return e.neg ? !res : res;
        }
        case 'As': return e.safe && !this.isType(this.eval(e.value, scope), e.type) ? null : this.eval(e.value, scope);
        case 'NotNull': {
          const v = this.eval(e.value, scope);
          if (v == null) throw new KException('NullPointerException', 'Value was null (!! operator)', e.line);
          return v;
        }
        case 'If': {
          const c = truthy(this.eval(e.cond, scope), e.line);
          if (c) return this.execBlock(e.then, new Scope(scope), true);
          if (e.els) return this.execBlock(e.els, new Scope(scope), true);
          return undefined;
        }
        case 'When': return this.evalWhen(e, scope);
        case 'Try': {
          try {
            return this.execBlock(e.body, new Scope(scope), true);
          } catch (ex) {
            if (!(ex instanceof KException) || ex.type === 'ApplicationNotResponding') throw ex;
            const c = e.catches.find(c => /^(Exception|Throwable|RuntimeException)$/.test(c.type) || c.type === ex.type || ex.type.endsWith(c.type));
            if (!c) throw ex;
            const s2 = new Scope(scope);
            s2.define(c.name, { excType: ex.type, excMessage: ex.message, kGet: n => n === 'message' || n === 'localizedMessage' ? ex.message : NF, kCall: n => n === 'printStackTrace' ? this.rt.log('E', 'System.err', ex.type + ': ' + ex.message) : NF });
            return this.execBlock(c.body, s2, true);
          } finally {
            if (e.fin) this.execBlock(e.fin, new Scope(scope));
          }
        }
        case 'ObjectExpr': {
          const cls = { name: 'object : ' + (e.supers[0] || 'Any'), funs: e.funs, props: e.props, inits: e.inits, supers: e.supers, ctorParams: [], file: this.file };
          const superArgs = (e.superArgs || []).map(a => this.eval(a.value, scope));
          const obj = this.instantiate(cls, [], null, e.line, scope);
          if (this.rt.objectHost) obj.host = this.rt.objectHost(e.supers[0] || '', superArgs, obj, this) || null;
          return obj;
        }
        case 'ClassRef': {
          const target = e.target;
          const name = target.k === 'Name' ? target.name : (target.k === 'Member' ? target.name : '?');
          return { classRef: name, kGet: n => (n === 'java' || n === 'simpleName' ? (n === 'simpleName' ? name : { classRef: name }) : NF) };
        }
        case 'FunRef': {
          if (!e.target) {
            const loc = scope.lookup(e.name);
            if (loc) return loc.vars.get(e.name).value;
            if (this.topFuns.has(e.name)) return this.makeFn(this.topFuns.get(e.name), this.globals, null);
            if (this.classes.has(e.name)) { const cls = this.classes.get(e.name); return (...args) => this.instantiate(cls, args, null, e.line); }
            if (!scope.thisObj) { const rt = this.rt; return (...args) => rt.builtinCall(e.name, args, this, e.line); }
          }
          const self = e.target ? this.eval(e.target, scope) : scope.thisObj;
          // String::length, Person::name – referencja do składowej typu
          if (self && self.userClass) return (o, ...args) => (args.length || this.findFun(self.userClass, e.name, -1) ? this.callMethod(o, e.name, args, e.line) : this.getMember(o, e.name, e.line));
          if (self && self.typeRef) return (o, ...args) => { try { return this.getMember(o, e.name, e.line); } catch (x) { return this.callMethod(o, e.name, args, e.line); } };
          return (...args) => this.callMethod(self, e.name, args, e.line);
        }
        case 'ListLit': return e.items.map(i => this.eval(i, scope));
        case 'StmtExpr': return this.exec(e.stmt, scope);
        case 'Block': return this.execBlock(e, new Scope(scope), true);
        default:
          if (['Prop', 'Assign', 'Return', 'Break', 'Continue', 'Throw', 'For', 'While', 'DoWhile', 'Fun', 'ExprStmt', 'Destructure', 'Class'].includes(e.k)) return this.exec(e, scope);
          throw new KException('InternalError', 'Unsupported syntax: ' + e.k, e.line);
      }
    }

    evalTemplate(src, scope, line) {
      let ast = this.exprCache.get(src);
      if (!ast) {
        try { ast = CC.kotlin.parseExpr(src); } catch (err) { throw new KException('CompileError', 'Bad string template: ${' + src + '}', line); }
        this.exprCache.set(src, ast);
      }
      return this.eval(ast, scope);
    }

    evalBin(e, scope) {
      if (e.op === '&&') return truthy(this.eval(e.left, scope), e.line) && truthy(this.eval(e.right, scope), e.line);
      if (e.op === '||') return truthy(this.eval(e.left, scope), e.line) || truthy(this.eval(e.right, scope), e.line);
      if (e.op === '?:') { const l = this.eval(e.left, scope); return l != null ? l : this.eval(e.right, scope); }
      return this.binary(e.op, this.eval(e.left, scope), this.eval(e.right, scope), e.line);
    }

    binary(op, l, r, line) {
      switch (op) {
        case '==': return keq(l, r);
        case '!=': return !keq(l, r);
        case '===': return l === r;
        case '!==': return l !== r;
        case '..': return new KRange(num(l), num(r));
        case '..<': return new KRange(num(l), num(r), 1, true);
      }
      if (l instanceof KObject) {
        const OPN = { '+': 'plus', '-': 'minus', '*': 'times', '/': 'div', '%': 'rem' };
        if (OPN[op] && this.findFun(l.cls, OPN[op], 1)) return this.callMethod(l, OPN[op], [r], line);
        if ('<>'.includes(op[0]) && this.findFun(l.cls, 'compareTo', 1)) { const c = num(this.callMethod(l, 'compareTo', [r], line)); return op === '<' ? c < 0 : op === '>' ? c > 0 : op === '<=' ? c <= 0 : c >= 0; }
        if (OPN[op]) { const ext = this.findExt(l, OPN[op], 1); if (ext) return this.callExt(ext, l, [r], line); }
      }
      if (op === '+' && (typeof l === 'string' || (l instanceof KChar && typeof r === 'string'))) return kStr(l) + kStr(r);
      if (op === '+' && Array.isArray(l)) return l.concat(Array.isArray(r) ? r : [r]);
      if (op === '-' && Array.isArray(l)) return l.filter(x => !(Array.isArray(r) ? r.some(y => keq(x, y)) : keq(x, r)));
      if (op === '+' && l instanceof Map && r instanceof KPair) { const m = new Map(l); m.set(r.first, r.second); return m; }
      if (op === '+' && l instanceof KChar && typeof r === 'number') return new KChar(String.fromCharCode(l.c.charCodeAt(0) + r));
      if ((l == null || r == null) && '+-*/%<>'.includes(op[0])) throw new KException('NullPointerException', `Operator '${op}' applied to null`, line);
      if (typeof l === 'string' || typeof r === 'string') {
        if (op === '<' || op === '>' || op === '<=' || op === '>=') { const c = kStr(l).localeCompare(kStr(r)); return op === '<' ? c < 0 : op === '>' ? c > 0 : op === '<=' ? c <= 0 : c >= 0; }
        if (op === '*' && typeof l === 'string') return l.repeat(num(r));
        throw new KException('CompileError', `Operator '${op}' cannot be applied to String`, line);
      }
      const f = isFloat(l) || isFloat(r);
      const a = num(l), b = num(r);
      if (!f && (isLong(l) || isLong(r))) {
        switch (op) {
          case '+': return new KLong(a + b);
          case '-': return new KLong(a - b);
          case '*': return new KLong(a * b);
          case '/': if (b === 0) throw new KException('ArithmeticException', '/ by zero', line); return new KLong(Math.trunc(a / b));
          case '%': if (b === 0) throw new KException('ArithmeticException', '/ by zero', line); return new KLong(a % b);
        }
      }
      switch (op) {
        case '+': return f ? new KFloat(a + b) : wrapInt(a + b, a, b);
        case '-': return f ? new KFloat(a - b) : wrapInt(a - b, a, b);
        case '*': return f ? new KFloat(a * b) : wrapInt(a * b, a, b);
        case '/':
          if (!f && b === 0) throw new KException('ArithmeticException', '/ by zero', line);
          return f ? new KFloat(a / b) : Math.trunc(a / b);
        case '%':
          if (!f && b === 0) throw new KException('ArithmeticException', '/ by zero', line);
          return mk(a % b, f);
        case '<': return a < b;
        case '>': return a > b;
        case '<=': return a <= b;
        case '>=': return a >= b;
      }
      throw new KException('InternalError', 'Unknown operator ' + op, line);
    }

    contains(coll, v, line) {
      if (coll instanceof KRange) return coll.has(v);
      if (coll instanceof KObject && this.findFun(coll.cls, 'contains', 1)) return this.callMethod(coll, 'contains', [v], line) === true;
      if (Array.isArray(coll)) return coll.some(x => keq(x, v));
      if (typeof coll === 'string') return coll.includes(kStr(v));
      if (coll instanceof Map) return [...coll.keys()].some(k => keq(k, v));
      if (coll instanceof Set) return [...coll].some(x => keq(x, v));
      throw new KException('TypeError', "Operator 'in' not applicable", line);
    }

    isType(v, type) {
      const t = type.replace(/[?<].*$/, '');
      switch (t) {
        case 'String': case 'CharSequence': return typeof v === 'string';
        case 'Int': case 'Short': case 'Byte': return typeof v === 'number';
        case 'Long': return typeof v === 'number' || v instanceof KLong;
        case 'Double': case 'Float': return v instanceof KFloat;
        case 'Number': case 'Comparable': return typeof v === 'number' || v instanceof KFloat || v instanceof KLong || (t === 'Comparable' && typeof v === 'string');
        case 'Boolean': return typeof v === 'boolean';
        case 'Char': return v instanceof KChar;
        case 'List': case 'MutableList': case 'ArrayList': case 'Array': case 'Collection': case 'Iterable': return Array.isArray(v);
        case 'Map': case 'MutableMap': case 'HashMap': return v instanceof Map;
        case 'Any': return v != null;
        default:
          if (v instanceof KObject) {
            const last = t.split('.').pop();
            const walk = (cls, d) => !!cls && d < 12 && (cls.name === last || cls.superName === last || (cls.supers || []).some(s => s.replace(/[<(].*$/, '').split('.').pop() === last) || this.superClasses(cls).some(c => walk(c, d + 1)));
            if (walk(v.cls, 0)) return true;
            if (/^(Exception|Throwable|RuntimeException)$/.test(last) && v.excType) return true;
            return false;
          }
          if (v && v.kIs) return v.kIs(t);
          return false;
      }
    }

    evalWhen(e, scope) {
      const s2 = new Scope(scope);
      const subj = e.subject ? this.eval(e.subject, scope) : undefined;
      if (e.bind) s2.define(e.bind, subj, false);
      for (const c of e.cases) {
        let hit = c.isElse;
        if (!hit) {
          for (const cond of c.conds) {
            if (cond.in !== undefined) hit = this.contains(this.eval(cond.in, s2), subj, e.line) !== !!cond.neg;
            else if (cond.is) hit = this.isType(subj, cond.is) !== !!cond.neg;
            else {
              const v = this.eval(cond.expr, s2);
              hit = e.subject ? keq(subj, v) : truthy(v, e.line);
            }
            if (hit) break;
          }
        }
        if (hit) return this.execBlock(c.body, new Scope(s2), true);
      }
      return undefined;
    }

    index(obj, idx, line) {
      if (obj == null) throw new KException('NullPointerException', 'Index on null', line);
      if (obj instanceof KObject && this.findFun(obj.cls, 'get', 1)) return this.callMethod(obj, 'get', [idx], line);
      if (Array.isArray(obj)) {
        const i = num(idx);
        if (i < 0 || i >= obj.length) throw new KException('IndexOutOfBoundsException', `Index ${i} out of bounds for length ${obj.length}`, line);
        return obj[i];
      }
      if (typeof obj === 'string') {
        const i = num(idx);
        if (i < 0 || i >= obj.length) throw new KException('StringIndexOutOfBoundsException', `index ${i}, length ${obj.length}`, line);
        return new KChar(obj[i]);
      }
      if (obj instanceof Map) { const k = this.mapKey(obj, idx); return obj.has(k) ? obj.get(k) : null; }
      if (obj.kIndex) return obj.kIndex(idx);
      throw new KException('TypeError', 'Cannot index ' + kStr(obj), line);
    }

    /* ---------- Nazwy ---------- */
    lookupName(e, scope) {
      const name = e.name;
      const s = scope.lookup(name);
      if (s) {
        const v = s.vars.get(name).value;
        if (v === undefined) throw new KException('UninitializedPropertyAccessException', `Variable '${name}' must be initialized`, e.line);
        return v;
      }
      // this i obiekty zewnętrzne
      for (let sc = scope; sc; sc = sc.parent) {
        const self = sc.thisObj;
        if (self && self !== (sc.parent && sc.parent.thisObj)) {
          const v = this.tryMember(self, name);
          if (v !== NF) {
            if (v === undefined && self instanceof KObject && self.fields.has(name)) throw new KException('UninitializedPropertyAccessException', `lateinit property ${name} has not been initialized`, e.line);
            return v;
          }
        }
      }
      // odbiorca prosty (with(list) { size }, fun String.shout() = uppercase())
      for (let sc = scope; sc; sc = sc.parent) {
        const self = sc.thisObj;
        if (self == null || self instanceof KObject || typeof self.kGet === 'function') continue;
        try { const v = this.rt.builtinMember(self instanceof KLong ? self.v : self, name, this, e.line); if (v !== NF) return v; } catch (x) { /* dalej */ }
        break;
      }
      if (this.topFuns.has(name)) return this.makeFn(this.topFuns.get(name), this.globals, null);
      if (this.classes.has(name)) { const c = this.classes.get(name); return c.kind === 'object' && !c.companionOf ? this.objectSingleton(c) : this.classValue(name); }
      const b = this.rt.builtin(name, this);
      if (b !== NF) return b;
      throw new KException('CompileError', `Unresolved reference: ${name}`, e.line);
    }

    classValue(name) {
      const cls = this.classes.get(name);
      const interp = this;
      return {
        userClass: cls,
        kGet(n) {
          if (cls.kind === 'enum' || hasMod(cls.mods, 'enum') || (cls.entries || []).length) {
            const en = interp.enumEntries(cls).find(o => o.enumName === n);
            if (en) return en;
            if (n === 'entries') return interp.enumEntries(cls).slice();
          }
          const nestedKey = cls.name + '.' + n;
          if (interp.classes.has(nestedKey)) { const nc = interp.classes.get(nestedKey); return nc.kind === 'object' ? interp.objectSingleton(nc) : interp.classValue(nestedKey); }
          if (cls.companion) { const c = interp.ensureCompanion(cls); const v = interp.tryMember(c, n); if (v !== NF) return v; }
          if (cls.kind === 'object') { const o = interp.objectSingleton(cls); return interp.tryMember(o, n); }
          return NF;
        },
        kCall(n, args) {
          if ((cls.entries || []).length) {
            if (n === 'values') return interp.enumEntries(cls).slice();
            if (n === 'valueOf') { const en = interp.enumEntries(cls).find(o => o.enumName === kStr(args[0])); if (!en) throw new KException('IllegalArgumentException', `No enum constant ${cls.name}.${kStr(args[0])}`); return en; }
          }
          const nestedKey = cls.name + '.' + n;
          if (interp.classes.has(nestedKey)) { const nc = interp.classes.get(nestedKey); return interp.instantiate(nc, args, interp.rt.classHost ? (o => interp.rt.classHost(nc, args, o, interp)) : null); }
          if (cls.companion) { const c = interp.ensureCompanion(cls); if (interp.findFun(c.cls, n, args.length)) return interp.callMethod(c, n, args); }
          if (cls.kind === 'object') return interp.callMethod(interp.objectSingleton(cls), n, args);
          return NF;
        }
      };
    }

    objectSingleton(cls) {
      if (!cls.singleton) cls.singleton = this.instantiate(cls, [], null);
      return cls.singleton;
    }

    /** Pobiera składową lub zwraca NF. */
    tryMember(obj, name) {
      if (obj instanceof KObject) {
        const f = this.getField(obj, name);
        if (f !== NF) return f;
        const fn = this.findFun(obj.cls, name, -1);
        if (fn) return this.makeFn(fn, obj.ctorScope || this.globals, obj);
        if (obj.enumName != null) { if (name === 'name') return obj.enumName; if (name === 'ordinal') return obj.ordinal; }
        if (obj.outerScope) { const s = obj.outerScope.lookup(name); if (s) return s.vars.get(name).value; }
        if (obj.host) { const v = obj.host.kGet(name); if (v !== NF) return v; }
        return NF;
      }
      if (obj && typeof obj.kGet === 'function') return obj.kGet(name);
      return NF;
    }

    getMember(obj, name, line) {
      if (obj && obj.superOf) obj = obj.superOf;
      if (obj instanceof KLong) obj = obj.v;
      const v = this.tryMember(obj, name);
      if (v !== NF) return v;
      if (this.extProps.size) { const ev = this.extGet(obj, name); if (ev !== NF) return ev; }
      const b = this.rt.builtinMember(obj, name, this, line);
      if (b !== NF) return b;
      throw new KException('CompileError', `Unresolved reference: ${name} (on ${this.typeName(obj)})`, line);
    }

    setMember(obj, name, value, line) {
      if (obj instanceof KObject) {
        if (obj.fields.has(name) || this.findProp(obj.cls, name)) {
          const pr = this.findProp(obj.cls, name);
          if (pr && !pr.mutable && obj.fields.get(name) !== undefined && !pr.setter) throw new KException('CompileError', `Val cannot be reassigned: ${name}`, line);
          this.putField(obj, name, value); return;
        }
        if (obj.extSet !== undefined) {}
        { const ep = this.extProps.get(name); if (ep && ep.setter && this.isType(obj, ep.receiver)) { this.runExtSetter(ep, obj, value); return; } }
        if (obj.host && obj.host.kSet(name, value) !== NF) return;
        obj.fields.set(name, value);
        return;
      }
      if (obj && typeof obj.kSet === 'function') {
        if (obj.kSet(name, value) !== NF) return;
      }
      throw new KException('CompileError', `Cannot assign '${name}' on ${this.typeName(obj)}`, line);
    }

    typeName(v) {
      if (v == null) return 'null';
      if (typeof v === 'string') return 'String';
      if (typeof v === 'number') return 'Int';
      if (v instanceof KFloat) return 'Double';
      if (typeof v === 'boolean') return 'Boolean';
      if (Array.isArray(v)) return 'List';
      if (v instanceof KObject) return v.cls.name;
      if (v.kType) return v.kType;
      return 'Any';
    }

    /* ---------- Wywołania ---------- */
    evalArgs(args, scope) {
      if (!args.some(a => a.spread)) return args.map(a => this.eval(a.value, scope));
      const out = [];
      for (const a of args) { const v = this.eval(a.value, scope); if (a.spread && v && v[Symbol.iterator] && typeof v !== 'string') out.push(...v); else out.push(v); }
      return out;
    }

    callExt(f, recv, args, line) {
      const fn = this.makeFn(f, this.globals, recv);
      fn.receiverValue = recv;
      return this.callFn(fn, args, line);
    }

    extGet(obj, name) {
      const ep = this.extProps.get(name);
      if (!ep || !(ep.getter || ep.init) || !(/^[A-Z]$/.test(ep.receiver) || this.isType(obj, ep.receiver))) return NF;
      const sc = new Scope(this.globals, obj);
      return ep.getter ? this.runFunctionBody(ep.getter, sc) : this.eval(ep.init, sc);
    }

    runExtSetter(ep, obj, value) {
      const sc = new Scope(this.globals, obj);
      sc.define(ep.setter.param, value, false);
      this.runFunctionBody(ep.setter.body, sc);
    }

    /** Enum: tworzy wpisy przy pierwszym użyciu. */
    enumEntries(cls) {
      if (cls.enumValues) return cls.enumValues;
      cls.enumValues = [];
      (cls.entries || []).forEach((en, i) => {
        const ecls = en.body && ((en.body.funs || []).length || (en.body.props || []).length)
          ? Object.assign({}, cls, { funs: [...(en.body.funs || []).map(f => Object.assign(f, { owner: cls })), ...(cls.funs || [])], props: [...(cls.props || []), ...(en.body.props || [])], enumValues: null })
          : cls;
        const args = (en.args || []).map(a => this.eval(a.value, this.globals));
        const o = this.instantiate(ecls, args, null, en.line);
        o.enumName = en.name; o.ordinal = i; o.enumCls = cls;
        cls.enumValues.push(o);
      });
      return cls.enumValues;
    }

    evalCall(e, scope) {
      const c = e.callee;
      if (c.k === 'Member') {
        const obj = this.eval(c.obj, scope);
        if (obj == null) {
          if (c.safe) return null;
          if (c.name === 'toString' && !e.args.length) return 'null';
          if (/^(isNullOrEmpty|isNullOrBlank|orEmpty)$/.test(c.name)) return c.name === 'orEmpty' ? '' : true;
          if (this.extFuns.has(c.name)) { const ext = (this.extFuns.get(c.name) || []).find(f => /\?$/.test(f.receiver || '') || f.receiverNullable); if (ext) return this.callExt(ext, null, this.evalArgs(e.args, scope), e.line); }
          throw new KException('NullPointerException', `Attempt to invoke method '${c.name}()' on a null object reference`, e.line);
        }
        const args = this.evalArgs(e.args, scope);
        return this.callMethod(obj, c.name, args, e.line, e.args, c.targs);
      }
      if (c.k === 'Name') {
        const name = c.name;
        const args = this.evalArgs(e.args, scope);
        // lokalne funkcje / zmienne funkcyjne
        const s = scope.lookup(name);
        if (s) return this.callFn(s.vars.get(name).value, args, e.line);
        // metody obiektu this (i zewnętrznych)
        for (let sc = scope; sc; sc = sc.parent) {
          const self = sc.thisObj;
          if (!self) continue;
          if (self instanceof KObject) {
            const fn = this.findFun(self.cls, name, args.length);
            if (fn) return this.callFn(this.makeFn(fn, self.ctorScope || this.globals, self), this.namedArgs(fn, e.args, args), e.line);
            if (this.extFuns.has(name)) { const ext = this.findExt(self, name, args.length); if (ext) return this.callExt(ext, self, args, e.line); }
            if (self.outerScope) { const os = self.outerScope.lookup(name); if (os) return this.callFn(os.vars.get(name).value, args, e.line); }
            if (self.host) { const r = self.host.kCall(name, args, this, c.targs); if (r !== NF) return r; }
          } else if (self.kCall) {
            const r = self.kCall(name, args, this, c.targs);
            if (r !== NF) return r;
          } else {
            if (this.extFuns.has(name)) { const ext = this.findExt(self, name, args.length); if (ext) return this.callExt(ext, self, args, e.line); }
            // odbiorca prosty: with(list) { first() }, fun String.shout() = uppercase()
            if (!['println', 'print', 'listOf', 'mutableListOf', 'repeat', 'require', 'check', 'error', 'TODO', 'maxOf', 'minOf'].includes(name)) {
              const pr = this.rt.builtinMethod(self instanceof KLong ? self.v : self, name, args, this, e.line, false);
              if (pr !== NF) return pr;
            }
          }
          const scoped = this.rt.builtinMethod(self, name, args, this, e.line, true);
          if (scoped !== NF) return scoped;
        }
        if (this.topFuns.has(name)) { const f = this.topFuns.get(name); return this.callFn(this.makeFn(f, this.globals, null), this.namedArgs(f, e.args, args), e.line); }
        if (this.classes.has(name)) {
          const cls = this.classes.get(name);
          if (cls.superName && /Activity$/.test(cls.superName)) throw new KException('InstantiationException', `Activities must be started with an Intent, not ${name}()`, e.line);
          const ctorArgs = this.namedCtorArgs(cls, e.args, args);
          return this.instantiate(cls, ctorArgs, this.rt.classHost ? (o => this.rt.classHost(cls, ctorArgs, o, this)) : null, e.line);
        }
        const b = this.rt.builtinCall(name, args, this, e.line, c.targs);
        if (b !== NF) return b;
        throw new KException('CompileError', `Unresolved reference: ${name}`, e.line);
      }
      const fnv = this.eval(c, scope);
      return this.callFn(fnv, this.evalArgs(e.args, scope), e.line);
    }

    namedArgs(fn, argNodes, values) {
      if (!argNodes.some(a => a.name)) return values;
      const out = new Array(fn.params.length);
      let pos = 0;
      argNodes.forEach((a, i) => {
        if (a.name) { const idx = fn.params.findIndex(p => p.name === a.name); if (idx >= 0) out[idx] = values[i]; }
        else out[pos++] = values[i];
      });
      return out;
    }

    namedCtorArgs(cls, argNodes, values) {
      if (!argNodes.some(a => a.name)) return values;
      return this.namedArgs({ params: cls.ctorParams }, argNodes, values);
    }

    callMethod(obj, name, args, line, argNodes, targs) {
      if (obj && obj.superOf) {
        const self = obj.superOf;
        // super.metoda() w hierarchii klas użytkownika (open/abstract, interfejsy z domyślnymi metodami)
        if (obj.fromCls) {
          for (const sup of this.superClasses(obj.fromCls)) {
            const f = this.findFun(sup, name, args.length);
            if (f && f.body) return this.callFn(this.makeFn(f, self.ctorScope || this.globals, self), args, line);
          }
        }
        if (name === 'onCreate' && self) self.superOnCreateCalled = true;
        // super.onCreate(...) itp. – metody hosta
        if (self && self.host) { const r = self.host.kCall(name, unL(args), this, targs, true); if (r !== NF) return r; }
        if (name === 'toString') return self && self.cls ? `${self.cls.name}@${(Math.abs(hash(self.cls.name)) % 0xffffff).toString(16)}` : 'null';
        if (name === 'equals') return self === args[0];
        if (name === 'hashCode') return hash(self && self.cls ? self.cls.name : '') | 0;
        return undefined;
      }
      if (obj instanceof KLong) {
        switch (name) {
          case 'toInt': return obj.v | 0;
          case 'toLong': return obj;
          case 'toDouble': case 'toFloat': return new KFloat(obj.v);
          case 'toString': return String(obj.v);
        }
        const r = this.callMethod(obj.v, name, args, line, argNodes, targs);
        return typeof r === 'number' && /^(plus|minus|times|div|rem|coerce|abs|absoluteValue|inc|dec|unaryMinus|sign)/.test(name) ? new KLong(r) : r;
      }
      if (typeof obj === 'number' && name === 'toLong') return new KLong(obj);
      if (obj instanceof KObject) {
        const fn = this.findFun(obj.cls, name, args.length);
        if (fn) return this.callFn(this.makeFn(fn, obj.ctorScope || this.globals, obj), argNodes ? this.namedArgs(fn, argNodes, args) : args, line);
        const field = this.getField(obj, name);
        if (field !== NF && (field instanceof KFn || typeof field === 'function')) return this.callFn(field, args, line);
        if (obj.host) { const r = obj.host.kCall(name, unL(args), this, targs); if (r !== NF) return r; }
        if (obj.enumName != null) {
          if (name === 'compareTo') return obj.ordinal - args[0].ordinal;
          if (name === 'toString') return obj.enumName;
        }
        if (this.extFuns.has(name)) { const ext = this.findExt(obj, name, args.length); if (ext) return this.callExt(ext, obj, args, line); }
        if (name === 'toString' && !args.length) return kStr(obj);
        if (name === 'equals') return keq(obj, args[0]);
        if (name === 'hashCode') return hasMod(obj.cls.mods, 'data') ? hash(kStr(obj)) | 0 : hash(obj.cls.name) | 0;
      } else if (obj && typeof obj.kCall === 'function') {
        const r = obj.kCall(name, (obj.isKotlinValue ? args : unL(args)), this, targs);
        if (r !== NF) return r;
      } else if (this.extFuns.has(name)) {
        const ext = this.findExt(obj, name, args.length);
        if (ext) return this.callExt(ext, obj, args, line);
      }
      if ((obj instanceof KFn || typeof obj === 'function') && name === 'invoke') return this.callFn(obj, args, line);
      const b = this.rt.builtinMethod(obj, name, args, this, line);
      if (b !== NF) return b;
      throw new KException('CompileError', `Unresolved reference: ${name}() on ${this.typeName(obj)}`, line);
    }
  }

  class KMapEntry {
    constructor(k, v) { this.key = k; this.value = v; }
    kGet(n) { return n === 'key' ? this.key : n === 'value' ? this.value : NF; }
    kComponent(i) { return i === 0 ? this.key : this.value; }
  }

  Object.assign(CC.kotlin, { Interpreter, KException, KLong, hasMod, ReturnSignal, BreakSignal, ContinueSignal, truthy, KFloat, KChar, KRange, RRef, KObject, KFn, KPair, KMapEntry, NF, kStr, keq, num, kFormat, Scope });
})();
