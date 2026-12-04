/*
 * emulator/kotlinStdlibExtra.js – rozszerzenia biblioteki standardowej symulatora:
 * Int/Long/Double.MAX_VALUE, String.format, pakiety (kotlin.math.sqrt), Regex, trimIndent/trimMargin,
 * compareBy/sortedWith, generateSequence, JSONObject/JSONArray, Observer.
 * Podpina się pod K.stdlib (method/member/globalCall) – najpierw próbuje tu, potem oryginał.
 */
(function () {
  'use strict';
  const CC = window.CC;
  const K = CC.kotlin;
  const { NF, KFloat, KChar, KLong, KException, kStr, keq, num, kFormat } = K;
  const F = v => new KFloat(v);
  const S = K.stdlib;
  const orig = { method: S.method, member: S.member, globalCall: S.globalCall };

  /* ---------- Typy liczbowe jako obiekty (Int.MAX_VALUE, Int::toString) ---------- */
  function numType(name, consts) {
    return {
      typeRef: true, kType: name,
      kGet: n => (n in consts ? consts[n] : NF),
      kCall: (n, a) => {
        if (n === 'valueOf' || n === 'parseInt') return S.toInt(kStr(a[0]));
        if (n === 'toString' || n === 'toHexString') return n === 'toHexString' ? (num(a[0]) >>> 0).toString(16) : kStr(a[0]);
        return NF;
      }
    };
  }
  const TYPES = {
    Int: numType('Int', { MAX_VALUE: 2147483647, MIN_VALUE: -2147483648, SIZE_BITS: 32, SIZE_BYTES: 4 }),
    Long: numType('Long', { MAX_VALUE: new KLong(9007199254740991), MIN_VALUE: new KLong(-9007199254740991), SIZE_BITS: 64 }),
    Short: numType('Short', { MAX_VALUE: 32767, MIN_VALUE: -32768 }),
    Byte: numType('Byte', { MAX_VALUE: 127, MIN_VALUE: -128 }),
    Double: numType('Double', { MAX_VALUE: F(Number.MAX_VALUE), MIN_VALUE: F(Number.MIN_VALUE), NaN: F(NaN), POSITIVE_INFINITY: F(Infinity), NEGATIVE_INFINITY: F(-Infinity) }),
    Float: numType('Float', { MAX_VALUE: F(3.4028235e38), MIN_VALUE: F(1.4e-45), NaN: F(NaN), POSITIVE_INFINITY: F(Infinity), NEGATIVE_INFINITY: F(-Infinity) }),
    Char: numType('Char', { MIN_VALUE: new KChar('\u0000'), MAX_VALUE: new KChar('￿') }),
    Boolean: numType('Boolean', {}),
    Any: numType('Any', {}),
    String: {
      typeRef: true, kType: 'String',
      kGet: n => (n === 'CASE_INSENSITIVE_ORDER' ? (a, b) => kStr(a).toLowerCase().localeCompare(kStr(b).toLowerCase()) : NF),
      kCall: (n, a) => {
        if (n === 'format') { const args = a[0] && a[0].kType === 'Locale' ? a.slice(1) : (typeof a[0] === 'string' ? a : a.slice(1)); return kFormat(kStr(args[0]), args.slice(1)); }
        if (n === 'valueOf') return kStr(a[0]);
        return NF;
      }
    }
  };

  /* ---------- Pakiety: kotlin.math.sqrt(2.0), java.util.Locale ---------- */
  function pkg(rt, interp, path) {
    return {
      kType: 'package', pkgPath: path,
      kGet(n) {
        if (/^[a-z]/.test(n) && !['PI', 'E'].includes(n)) {
          // stała/funkcja z małej litery w pakiecie (kotlin.math.PI to wielka) albo podpakiet
          return pkg(rt, interp, path + '.' + n);
        }
        if (interp.classes.has(n)) return interp.classValue(n);
        const g = rt.builtin(n, interp);
        return g;
      },
      kCall(n, args) { return rt.builtinCall(n, args, interp); }
    };
  }

  /* ---------- Regex ---------- */
  function toRe(r, flags) {
    if (r instanceof RegExp) return new RegExp(r.source, (flags || '') + r.flags.replace(/g/g, '').replace(flags || '', ''));
    return new RegExp(kStr(r).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), flags || '');
  }
  function matchResult(m) {
    if (!m) return null;
    const groups = [...m].map(x => (x == null ? '' : x));
    return {
      kType: 'MatchResult',
      kGet: n => (n === 'value' ? m[0] : n === 'groupValues' ? groups : n === 'range' ? new K.KRange(m.index, m.index + m[0].length - 1) : n === 'groups' ? groups : n === 'destructured' ? { kComponent: i => groups[i + 1] } : NF),
      kCall: n => (n === 'next' ? null : NF),
      kComponent: i => groups[i]
    };
  }
  function regexMethod(re, name, args, interp) {
    const a0 = args[0];
    switch (name) {
      case 'matches': return new RegExp('^(?:' + re.source + ')$', re.flags.replace('g', '')).test(kStr(a0));
      case 'containsMatchIn': return toRe(re).test(kStr(a0));
      case 'find': return matchResult(toRe(re).exec(kStr(a0)));
      case 'findAll': return [...kStr(a0).matchAll(toRe(re, 'g'))].map(matchResult);
      case 'replace': return typeof args[1] === 'string' ? kStr(a0).replace(toRe(re, 'g'), args[1].replace(/\$(\d)/g, '$$$1')) : kStr(a0).replace(toRe(re, 'g'), (...m) => kStr(interp.callFn(args[1], [matchResult(Object.assign(m.slice(0, -2), { index: m[m.length - 2] }))])));
      case 'replaceFirst': return kStr(a0).replace(toRe(re), kStr(args[1]));
      case 'split': return kStr(a0).split(toRe(re, 'g'));
      case 'toString': return re.source;
      case 'pattern': return re.source;
    }
    return NF;
  }

  /* ---------- Teksty ---------- */
  function trimIndent(s) {
    const lines = s.split('\n');
    if (lines.length && !lines[0].trim()) lines.shift();
    if (lines.length && !lines[lines.length - 1].trim()) lines.pop();
    const ind = Math.min(...lines.filter(l => l.trim()).map(l => l.match(/^[ \t]*/)[0].length), Infinity);
    return lines.map(l => l.slice(Number.isFinite(ind) ? ind : 0)).join('\n');
  }
  function trimMargin(s, prefix) {
    const p = prefix || '|';
    const lines = s.split('\n');
    if (lines.length && !lines[0].trim()) lines.shift();
    if (lines.length && !lines[lines.length - 1].trim()) lines.pop();
    return lines.map(l => { const t = l.replace(/^[ \t]*/, ''); return t.startsWith(p) ? t.slice(p.length) : l; }).join('\n');
  }
  const charSet = args => args.map(a => kStr(a)).join('');
  function stringExtra(s, name, args, interp) {
    const a0 = args[0];
    switch (name) {
      case 'trimIndent': return trimIndent(s);
      case 'trimMargin': return trimMargin(s, a0 != null ? kStr(a0) : '|');
      case 'prependIndent': return s.split('\n').map(l => (a0 != null ? kStr(a0) : '    ') + l).join('\n');
      case 'trimEnd': case 'trimStart': case 'trim':
        if (!args.length) return NF;
        if (a0 instanceof K.KFn || typeof a0 === 'function') {
          const test = c => !!interp.callFn(a0, [new KChar(c)]);
          let a = 0, b = s.length;
          if (name !== 'trimEnd') while (a < b && test(s[a])) a++;
          if (name !== 'trimStart') while (b > a && test(s[b - 1])) b--;
          return s.slice(a, b);
        } else {
          const set = charSet(args);
          let a = 0, b = s.length;
          if (name !== 'trimEnd') while (a < b && set.includes(s[a])) a++;
          if (name !== 'trimStart') while (b > a && set.includes(s[b - 1])) b--;
          return s.slice(a, b);
        }
      case 'split': if (a0 instanceof RegExp) return s.split(toRe(a0, 'g')); return NF;
      case 'replace': if (a0 instanceof RegExp) return regexMethod(a0, 'replace', [s, args[1]], interp); if (args.length >= 2 && typeof args[args.length - 1] === 'boolean' && args[args.length - 1]) return s.replace(new RegExp(kStr(a0).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), kStr(args[1])); return NF;
      case 'matches': if (a0 instanceof RegExp) return regexMethod(a0, 'matches', [s], interp); return NF;
      case 'contains': if (a0 instanceof RegExp) return toRe(a0).test(s); if (args.length === 2 && args[1] === true) return s.toLowerCase().includes(kStr(a0).toLowerCase()); return NF;
      case 'equals': if (args.length === 2) return args[1] ? s.toLowerCase() === kStr(a0).toLowerCase() : s === kStr(a0); return NF;
      case 'format': return kFormat(s, args);
      case 'toLong': return new KLong(S.toInt(s));
      case 'toLongOrNull': { const v = S.toInt(s, 0, true); return v == null ? null : new KLong(v); }
      case 'toRegex': return new RegExp(s);
      case 'asSequence': return seqFromArray(s.split('').map(c => new KChar(c)));
      case 'chunked': { const n = num(a0); const out = []; for (let i = 0; i < s.length; i += n) out.push(s.slice(i, i + n)); return out; }
      case 'windowed': { const n = num(a0); const out = []; for (let i = 0; i + n <= s.length; i++) out.push(s.slice(i, i + n)); return out; }
      case 'zip': { const o = kStr(a0); const out = []; for (let i = 0; i < Math.min(s.length, o.length); i++) out.push(new K.KPair(new KChar(s[i]), new KChar(o[i]))); return out; }
      case 'sumOf': return s.split('').reduce((t, c) => t + num(interp.callFn(a0, [new KChar(c)])), 0);
      case 'filterNot': return s.split('').filter(c => !interp.callFn(a0, [new KChar(c)])).join('');
      case 'none': return !s.split('').some(c => interp.callFn(a0, [new KChar(c)]));
      case 'indexOfFirst': return s.split('').findIndex(c => interp.callFn(a0, [new KChar(c)]));
      case 'groupBy': { const m = new Map(); s.split('').forEach(c => { const k = interp.callFn(a0, [new KChar(c)]); const key = [...m.keys()].find(x => keq(x, k)); if (key === undefined) m.set(k, [new KChar(c)]); else m.get(key).push(new KChar(c)); }); return m; }
      case 'toSet': return new Set(s.split('').map(c => new KChar(c)));
      case 'single': if (s.length !== 1) throw new KException('IllegalArgumentException', 'Char sequence has wrong length'); return new KChar(s);
      case 'last': if (!args.length) { if (!s.length) throw new KException('NoSuchElementException', 'Char sequence is empty.'); return new KChar(s[s.length - 1]); } return NF;
    }
    return NF;
  }

  /* ---------- Komparatory ---------- */
  const isFnV = v => v instanceof K.KFn || typeof v === 'function';
  function cmpVal(a, b) {
    if (a == null && b == null) return 0;
    if (a == null) return -1;
    if (b == null) return 1;
    if (typeof a === 'string' && typeof b === 'string') return a < b ? -1 : a > b ? 1 : 0;
    if (a && a.enumName != null && b && b.enumName != null) return a.ordinal - b.ordinal;
    if (a instanceof K.KObject && a.interp && a.interp.findFun(a.cls, 'compareTo', 1)) return num(a.interp.callMethod(a, 'compareTo', [b]));
    if (typeof a === 'boolean') return (a ? 1 : 0) - (b ? 1 : 0);
    return num(a) - num(b);
  }
  function makeComparator(fn) {
    const c = (a, b) => fn(a, b);
    c.isComparator = true;
    return c;
  }
  function compareBy(interp, sels, desc) {
    return makeComparator((a, b) => {
      for (const s of sels) {
        const r = cmpVal(interp.callFn(s, [a]), interp.callFn(s, [b]));
        if (r) return desc ? -r : r;
      }
      return 0;
    });
  }
  const runCmp = (interp, c, a, b) => num(typeof c === 'function' ? c(a, b) : interp.callFn(c, [a, b]));
  function comparatorMethod(c, name, args, interp) {
    switch (name) {
      case 'compare': return runCmp(interp, c, args[0], args[1]);
      case 'reversed': return makeComparator((a, b) => -runCmp(interp, c, a, b));
      case 'thenBy': case 'thenByDescending': {
        const next = args.length === 2 ? args[1] : args[0];
        const isCmp = args.length === 2 || (isFnV(next) && next.isComparator);
        return makeComparator((a, b) => {
          const r = runCmp(interp, c, a, b);
          if (r) return r;
          const r2 = isCmp ? runCmp(interp, next, a, b) : cmpVal(interp.callFn(next, [a]), interp.callFn(next, [b]));
          return name === 'thenByDescending' ? -r2 : r2;
        });
      }
      case 'then': case 'thenComparator': return makeComparator((a, b) => runCmp(interp, c, a, b) || runCmp(interp, args[0], a, b));
      case 'invoke': return NF;
    }
    return NF;
  }

  /* ---------- Sekwencje (leniwe) ---------- */
  function Seq(gen) { this.gen = gen; this.kType = 'Sequence'; }
  Seq.prototype[Symbol.iterator] = function () { return this.gen(); };
  const seqFromArray = arr => new Seq(function* () { yield* arr; });
  function seqMethod(seq, name, args, interp) {
    const a0 = args[0];
    const call = (f, ...v) => interp.callFn(f, v);
    switch (name) {
      case 'take': { const n = num(a0); return new Seq(function* () { if (n <= 0) return; let i = 0; for (const x of seq) { yield x; if (++i >= n) return; } }); }
      case 'drop': { const n = num(a0); return new Seq(function* () { let i = 0; for (const x of seq) if (i++ >= n) yield x; }); }
      case 'takeWhile': return new Seq(function* () { for (const x of seq) { if (!call(a0, x)) return; yield x; } });
      case 'dropWhile': return new Seq(function* () { let d = true; for (const x of seq) { if (d && call(a0, x)) continue; d = false; yield x; } });
      case 'map': return new Seq(function* () { for (const x of seq) yield call(a0, x); });
      case 'mapIndexed': return new Seq(function* () { let i = 0; for (const x of seq) yield call(a0, i++, x); });
      case 'mapNotNull': return new Seq(function* () { for (const x of seq) { const v = call(a0, x); if (v != null) yield v; } });
      case 'filter': return new Seq(function* () { for (const x of seq) if (call(a0, x)) yield x; });
      case 'filterNot': return new Seq(function* () { for (const x of seq) if (!call(a0, x)) yield x; });
      case 'onEach': return new Seq(function* () { for (const x of seq) { call(a0, x); yield x; } });
      case 'first': for (const x of seq) if (!a0 || call(a0, x)) return x; throw new KException('NoSuchElementException', 'Sequence is empty.');
      case 'firstOrNull': for (const x of seq) if (!a0 || call(a0, x)) return x; return null;
      case 'elementAt': { let i = 0; for (const x of seq) if (i++ === num(a0)) return x; throw new KException('IndexOutOfBoundsException', 'Sequence doesn\'t contain element at index ' + num(a0)); }
      case 'find': for (const x of seq) if (call(a0, x)) return x; return null;
      case 'any': for (const x of seq) if (!a0 || call(a0, x)) return true; return false;
      case 'iterator': { const it = seq[Symbol.iterator](); let nx = it.next(); return { kCall: n => (n === 'hasNext' ? !nx.done : n === 'next' ? (() => { const v = nx.value; nx = it.next(); return v; })() : NF) }; }
      case 'asSequence': return seq;
      case 'toList': case 'toMutableList': return [...guard(seq)];
      case 'toSet': return new Set(guard(seq));
    }
    const arr = [...guard(seq)];
    return S.method(arr, name, args, interp);
  }
  function* guard(seq) { let i = 0; for (const x of seq) { if (++i > 100000) throw new KException('OutOfMemoryError', 'Infinite sequence – use take(n)'); yield x; } }

  /* ---------- JSON ---------- */
  function toJs(v) {
    if (v == null) return null;
    if (v instanceof JsonObj) return v.o;
    if (v instanceof JsonArr) return v.a;
    if (v instanceof KFloat || v instanceof KLong) return v.v;
    if (v instanceof KChar) return v.c;
    if (Array.isArray(v)) return v.map(toJs);
    return v;
  }
  function fromJs(v) {
    if (v === null || v === undefined) return null;
    if (Array.isArray(v)) return new JsonArr(v);
    if (typeof v === 'object') return new JsonObj(v);
    if (typeof v === 'number') return Number.isInteger(v) ? v : F(v);
    return v;
  }
  function jsonParse(s, arr) {
    try { const v = JSON.parse(kStr(s)); if (arr !== Array.isArray(v)) throw new Error('type'); return v; } catch (e) { throw new KException('JSONException', 'Value ' + kStr(s).slice(0, 40) + ' cannot be converted to ' + (arr ? 'JSONArray' : 'JSONObject')); }
  }
  class JsonObj {
    constructor(o) { this.o = o || {}; this.kType = 'JSONObject'; this.isKotlinValue = true; }
    kGet() { return NF; }
    kCall(n, a) {
      const key = kStr(a[0]);
      const need = () => { if (!(key in this.o)) throw new KException('JSONException', `No value for ${key}`); return this.o[key]; };
      switch (n) {
        case 'put': this.o[key] = toJs(a[1]); return this;
        case 'has': return key in this.o;
        case 'isNull': return this.o[key] == null;
        case 'remove': { const v = this.o[key]; delete this.o[key]; return fromJs(v); }
        case 'get': return fromJs(need());
        case 'opt': return fromJs(this.o[key]);
        case 'getString': return kStr(need());
        case 'optString': return key in this.o && this.o[key] != null ? kStr(this.o[key]) : (a.length > 1 ? a[1] : '');
        case 'getInt': return Math.trunc(Number(need()));
        case 'optInt': return key in this.o ? Math.trunc(Number(this.o[key])) || 0 : (a.length > 1 ? a[1] : 0);
        case 'getLong': return new KLong(Number(need()));
        case 'getDouble': return F(Number(need()));
        case 'optDouble': return F(key in this.o ? Number(this.o[key]) : (a.length > 1 ? num(a[1]) : NaN));
        case 'getBoolean': return !!need();
        case 'optBoolean': return key in this.o ? !!this.o[key] : (a.length > 1 ? a[1] : false);
        case 'getJSONObject': return new JsonObj(need());
        case 'optJSONObject': return this.o[key] && typeof this.o[key] === 'object' ? new JsonObj(this.o[key]) : null;
        case 'getJSONArray': return new JsonArr(need());
        case 'optJSONArray': return Array.isArray(this.o[key]) ? new JsonArr(this.o[key]) : null;
        case 'keys': return Object.keys(this.o);
        case 'length': return Object.keys(this.o).length;
        case 'toString': return a.length ? JSON.stringify(this.o, null, num(a[0])) : JSON.stringify(this.o);
      }
      return NF;
    }
    kToString() { return JSON.stringify(this.o); }
  }
  class JsonArr {
    constructor(a) { this.a = a || []; this.kType = 'JSONArray'; this.isKotlinValue = true; }
    kGet() { return NF; }
    kCall(n, a) {
      const i = num(a[0]);
      const need = () => { if (i < 0 || i >= this.a.length) throw new KException('JSONException', `Index ${i} out of range [0..${this.a.length})`); return this.a[i]; };
      switch (n) {
        case 'length': return this.a.length;
        case 'put': if (a.length === 2) this.a[i] = toJs(a[1]); else this.a.push(toJs(a[0])); return this;
        case 'get': return fromJs(need());
        case 'opt': return fromJs(this.a[i]);
        case 'getString': return kStr(need());
        case 'optString': return this.a[i] != null ? kStr(this.a[i]) : '';
        case 'getInt': return Math.trunc(Number(need()));
        case 'getDouble': return F(Number(need()));
        case 'getBoolean': return !!need();
        case 'getJSONObject': return new JsonObj(need());
        case 'getJSONArray': return new JsonArr(need());
        case 'remove': return fromJs(this.a.splice(i, 1)[0]);
        case 'toString': return a.length ? JSON.stringify(this.a, null, i) : JSON.stringify(this.a);
      }
      return NF;
    }
    kToString() { return JSON.stringify(this.a); }
  }

  /* ---------- Podpięcie ---------- */
  S.member = function (obj, name, interp, line) {
    if (obj instanceof RegExp && name === 'pattern') return obj.source;
    if (obj instanceof JsonArr && name === 'length') return obj.a.length;
    return orig.member(obj, name, interp, line);
  };

  S.method = function (obj, name, args, interp, line, implicit) {
    if (!implicit) {
      if (typeof obj === 'string') { const r = stringExtra(obj, name, args, interp); if (r !== NF) return r; }
      else if (obj instanceof RegExp) { const r = regexMethod(obj, name, args, interp); if (r !== NF) return r; }
      else if (obj instanceof Seq) return seqMethod(obj, name, args, interp);
      else if (typeof obj === 'function' || obj instanceof K.KFn) { const r = comparatorMethod(obj, name, args, interp); if (r !== NF) return r; }
      else if (Array.isArray(obj) || obj instanceof Set || obj instanceof K.KRange) {
        const list = Array.isArray(obj) ? obj : [...obj];
        switch (name) {
          case 'sortedWith': return list.slice().sort((a, b) => runCmp(interp, args[0], a, b));
          case 'sortWith': if (Array.isArray(obj)) { obj.sort((a, b) => runCmp(interp, args[0], a, b)); return undefined; } break;
          case 'maxWith': case 'maxWithOrNull': return list.length ? list.reduce((m, x) => (runCmp(interp, args[0], x, m) > 0 ? x : m)) : (name === 'maxWith' ? (() => { throw new KException('NoSuchElementException', 'Collection is empty.'); })() : null);
          case 'minWith': case 'minWithOrNull': return list.length ? list.reduce((m, x) => (runCmp(interp, args[0], x, m) < 0 ? x : m)) : null;
          case 'sorted': if (list.some(x => x instanceof K.KObject || (x && x.enumName != null))) return list.slice().sort(cmpVal); break;
          case 'asSequence': return seqFromArray(list);
          case 'windowed': { const n = num(args[0]), st = num(args[1] || 1); const out = []; for (let i = 0; i + n <= list.length; i += st) out.push(list.slice(i, i + n)); return out; }
          case 'sumOf': if (args.length && list.length && list.every(x => true)) { let isF = false; const t = list.reduce((s, x) => { const v = interp.callFn(args[0], [x]); if (v instanceof KFloat) isF = true; return s + num(v); }, 0); return isF ? F(t) : t; } break;
          case 'union': return [...new Set([...list, ...args[0]])];
          case 'intersect': return new Set(list.filter(x => [...args[0]].some(y => keq(x, y))));
          case 'subtract': return new Set(list.filter(x => ![...args[0]].some(y => keq(x, y))));
          case 'scan': case 'runningFold': { let acc = args[0]; const out = [acc]; for (const x of list) { acc = interp.callFn(args[1], [acc, x]); out.push(acc); } return out; }
          case 'runningReduce': { if (!list.length) return []; let acc = list[0]; const out = [acc]; for (const x of list.slice(1)) { acc = interp.callFn(args[0], [acc, x]); out.push(acc); } return out; }
          case 'elementAtOrNull': return list[num(args[0])] ?? null;
          case 'singleOrNull': return list.length === 1 ? list[0] : null;
          case 'sumOfDouble': break;
          case 'maxOf': case 'minOf': if (args.length === 1 && isFnV(args[0])) { if (!list.length) throw new KException('NoSuchElementException', 'Collection is empty.'); const vs = list.map(x => interp.callFn(args[0], [x])); return vs.reduce((m, v) => (name === 'maxOf' ? (cmpVal(v, m) > 0 ? v : m) : (cmpVal(v, m) < 0 ? v : m))); } break;
          case 'binarySearch': { let lo = 0, hi = list.length - 1; while (lo <= hi) { const mid = (lo + hi) >> 1; const c = cmpVal(list[mid], args[0]); if (c === 0) return mid; if (c < 0) lo = mid + 1; else hi = mid - 1; } return -(lo + 1); }
        }
      } else if (obj instanceof Map) {
        switch (name) {
          case 'toSortedMap': return new Map([...obj].sort((a, b) => cmpVal(a[0], b[0])));
          case 'mapValues': return new Map([...obj].map(([k, v]) => [k, interp.callFn(args[0], [new K.KMapEntry(k, v)])]));
          case 'mapKeys': return new Map([...obj].map(([k, v]) => [interp.callFn(args[0], [new K.KMapEntry(k, v)]), v]));
          case 'filterKeys': return new Map([...obj].filter(([k]) => interp.callFn(args[0], [k])));
          case 'filterValues': return new Map([...obj].filter(([, v]) => interp.callFn(args[0], [v])));
          case 'entries': return [...obj].map(([k, v]) => new K.KMapEntry(k, v));
          case 'maxByOrNull': case 'minByOrNull': { const es = [...obj].map(([k, v]) => new K.KMapEntry(k, v)); if (!es.length) return null; const vs = es.map(e => interp.callFn(args[0], [e])); let bi = 0; vs.forEach((v, i) => { if (name === 'maxByOrNull' ? cmpVal(v, vs[bi]) > 0 : cmpVal(v, vs[bi]) < 0) bi = i; }); return es[bi]; }
          case 'toList': return [...obj].map(([k, v]) => new K.KPair(k, v));
          case 'any': return [...obj].some(([k, v]) => interp.callFn(args[0], [new K.KMapEntry(k, v)]));
          case 'all': return [...obj].every(([k, v]) => interp.callFn(args[0], [new K.KMapEntry(k, v)]));
          case 'sumOf': return [...obj].reduce((t, [k, v]) => t + num(interp.callFn(args[0], [new K.KMapEntry(k, v)])), 0);
        }
      } else if (typeof obj === 'number' || obj instanceof KFloat) {
        switch (name) {
          case 'toLong': return new KLong(num(obj));
          case 'format': break;
          case 'toChar': return new KChar(String.fromCharCode(num(obj)));
          case 'toBigDecimal': return obj;
          case 'roundToInt': return Math.round(num(obj));
          case 'toString': if (args.length === 1) return Math.trunc(num(obj)).toString(num(args[0])); break;
          case 'coerceIn': if (args.length === 1 && args[0] instanceof K.KRange) return Math.min(Math.max(num(obj), args[0].from), args[0].to); break;
        }
      }
    }
    return orig.method(obj, name, args, interp, line, implicit);
  };

  S.globalCall = function (name, args, interp, line) {
    const a0 = args[0];
    switch (name) {
      case 'generateSequence':
        if (args.length === 1) return new Seq(function* () { for (;;) { const v = interp.callFn(a0, []); if (v == null) return; yield v; } });
        return new Seq(function* () { let v = a0; while (v != null) { yield v; v = interp.callFn(args[1], [v]); } });
      case 'sequenceOf': return seqFromArray(args);
      case 'sequence': return NF;
      case 'compareBy': return compareBy(interp, args, false);
      case 'compareByDescending': return compareBy(interp, args, true);
      case 'naturalOrder': return makeComparator(cmpVal);
      case 'reverseOrder': return makeComparator((a, b) => -cmpVal(a, b));
      case 'Comparator': return makeComparator((a, b) => num(interp.callFn(a0, [a, b])));
      case 'compareValues': return Math.sign(cmpVal(a0, args[1]));
      case 'JSONObject': return new JsonObj(a0 == null ? {} : (a0 instanceof Map ? Object.fromEntries([...a0].map(([k, v]) => [kStr(k), toJs(v)])) : jsonParse(a0, false)));
      case 'JSONArray': return new JsonArr(a0 == null ? [] : (Array.isArray(a0) ? a0.map(toJs) : jsonParse(a0, true)));
      case 'Observer': return a0;
      case 'Regex': return new RegExp(kStr(a0), args[1] && /IGNORE_CASE/.test(kStr(args[1])) ? 'i' : '');
      case 'require': if (!args[0]) throw new KException('IllegalArgumentException', args[1] ? kStr(interp.callFn(args[1], [])) : 'Failed requirement.', line); return undefined;
      case 'check': if (!args[0]) throw new KException('IllegalStateException', args[1] ? kStr(interp.callFn(args[1], [])) : 'Check failed.', line); return undefined;
      case 'requireNotNull': case 'checkNotNull': if (a0 == null) throw new KException(name === 'requireNotNull' ? 'IllegalArgumentException' : 'IllegalStateException', args[1] ? kStr(interp.callFn(args[1], [])) : 'Required value was null.', line); return a0;
      case 'hypot': return F(Math.hypot(num(a0), num(args[1])));
      case 'atan2': return F(Math.atan2(num(a0), num(args[1])));
      case 'tan': case 'asin': case 'acos': case 'atan': case 'exp': case 'ln': case 'log10': case 'log2': case 'cbrt': case 'truncate':
        return F({ ln: Math.log }[name] ? Math.log(num(a0)) : Math[name](num(a0)));
      case 'sign': return F(Math.sign(num(a0)));
      case 'Long': return NF;
    }
    return orig.globalCall(name, args, interp, line);
  };

  /** Globalne nazwy (bez wywołania): Int, String, kotlin, java, PI... */
  function global(name, interp, rt) {
    if (TYPES[name]) return TYPES[name];
    switch (name) {
      case 'kotlin': case 'java': case 'javax': case 'androidx': case 'com': case 'org': case 'kotlinx': return pkg(rt, interp, name);
      case 'PI': return F(Math.PI);
      case 'E': return F(Math.E);
      case 'RegexOption': return { kGet: n => 'RegexOption.' + n };
      case 'Collections': return { kCall: (n, a) => (n === 'shuffle' ? (a[0].sort(() => Math.random() - 0.5), undefined) : n === 'sort' ? (a[0].sort(cmpVal), undefined) : n === 'reverse' ? (a[0].reverse(), undefined) : n === 'max' ? a[0].reduce((m, x) => (cmpVal(x, m) > 0 ? x : m)) : n === 'min' ? a[0].reduce((m, x) => (cmpVal(x, m) < 0 ? x : m)) : NF), kGet: () => NF };
    }
    return undefined;
  }

  K.stdlibExtra = { global, pkg, JsonObj, JsonArr, Seq, cmpVal, TYPES };
})();
