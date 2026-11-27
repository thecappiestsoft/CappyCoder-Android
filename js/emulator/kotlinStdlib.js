/*
 * emulator/kotlinStdlib.js – biblioteka standardowa Kotlina dla symulacji:
 * String, liczby, listy, mapy, zakresy, funkcje zakresu (let/apply/also/run/takeIf),
 * funkcje globalne (listOf, mutableListOf, repeat, maxOf, println...).
 */
(function () {
  'use strict';
  const CC = window.CC;
  const K = CC.kotlin;
  const { NF, KFloat, KChar, KRange, KPair, KException, kStr, keq, num, kFormat } = K;

  const F = v => new KFloat(v);
  const isNum = v => typeof v === 'number' || v instanceof KFloat;

  function toInt(s, line, orNull) {
    const t = String(s).trim();
    if (/^[+-]?\d+$/.test(t)) return parseInt(t, 10);
    if (orNull) return null;
    throw new KException('NumberFormatException', `For input string: "${s}"`, line);
  }
  function toDouble(s, line, orNull) {
    const t = String(s).trim();
    if (/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?[fFdD]?$/.test(t)) return F(parseFloat(t));
    if (orNull) return null;
    throw new KException('NumberFormatException', `For input string: "${s}"`, line);
  }

  function cmp(a, b) {
    if (isNum(a) && isNum(b)) return num(a) - num(b);
    return kStr(a).localeCompare(kStr(b));
  }

  /* ---------- Właściwości ---------- */
  function member(obj, name, interp, line) {
    if (typeof obj === 'string') {
      switch (name) {
        case 'length': return obj.length;
        case 'indices': return new KRange(0, obj.length, 1, true);
        case 'lastIndex': return obj.length - 1;
      }
    }
    if (obj instanceof KChar) {
      switch (name) {
        case 'code': return obj.c.charCodeAt(0);
      }
    }
    if (isNum(obj)) {
      switch (name) {
        case 'absoluteValue': return obj instanceof KFloat ? F(Math.abs(obj.v)) : Math.abs(obj);
        case 'sign': return Math.sign(num(obj));
      }
    }
    if (Array.isArray(obj)) {
      switch (name) {
        case 'size': return obj.length;
        case 'indices': return new KRange(0, obj.length, 1, true);
        case 'lastIndex': return obj.length - 1;
      }
    }
    if (obj instanceof Map) {
      switch (name) {
        case 'size': return obj.size;
        case 'keys': return [...obj.keys()];
        case 'values': return [...obj.values()];
        case 'entries': return [...obj].map(([k, v]) => new K.KMapEntry(k, v));
      }
    }
    if (obj instanceof Set && name === 'size') return obj.size;
    if (obj instanceof KPair) { if (name === 'first') return obj.first; if (name === 'second') return obj.second; }
    if (obj instanceof KRange) {
      if (name === 'first') return obj.from;
      if (name === 'last') return obj.exclusive ? obj.to - 1 : obj.to;
      if (name === 'step') return obj.step;
    }
    return NF;
  }

  /* ---------- Metody ---------- */
  function call(interp, fn, ...args) { return interp.callFn(fn, args); }

  function method(obj, name, args, interp, line, implicit) {
    const a0 = args[0], a1 = args[1];
    // Funkcje zakresu dostępne dla wszystkich obiektów
    switch (name) {
      case 'let': if (args.length === 1) return call(interp, a0, obj); break;
      case 'also': if (args.length === 1) { call(interp, a0, obj); return obj; } break;
      case 'apply': if (args.length === 1) { interp.callWithReceiver(a0, obj, []); return obj; } break;
      case 'run': if (args.length === 1 && !implicit) return interp.callWithReceiver(a0, obj, []); break;
      case 'takeIf': if (args.length === 1) return call(interp, a0, obj) ? obj : null; break;
      case 'takeUnless': if (args.length === 1) return call(interp, a0, obj) ? null : obj; break;
      case 'toString': if (!args.length && !implicit) return kStr(obj); break;
      case 'equals': if (args.length === 1 && !implicit) return keq(obj, a0); break;
      case 'hashCode': if (!implicit) return kStr(obj).split('').reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 0); break;
    }
    if (implicit) return NF;

    if (typeof obj === 'string') return stringMethod(obj, name, args, interp, line);
    if (obj instanceof KChar) {
      switch (name) {
        case 'isDigit': return /\d/.test(obj.c);
        case 'isLetter': return /\p{L}/u.test(obj.c);
        case 'isLetterOrDigit': return /[\p{L}\d]/u.test(obj.c);
        case 'isWhitespace': return /\s/.test(obj.c);
        case 'isUpperCase': return obj.c !== obj.c.toLowerCase();
        case 'isLowerCase': return obj.c !== obj.c.toUpperCase();
        case 'uppercase': return obj.c.toUpperCase();
        case 'uppercaseChar': return new KChar(obj.c.toUpperCase());
        case 'lowercase': return obj.c.toLowerCase();
        case 'lowercaseChar': return new KChar(obj.c.toLowerCase());
        case 'digitToInt': return parseInt(obj.c, 10);
        case 'toInt': return obj.c.charCodeAt(0);
      }
    }
    if (isNum(obj)) return numberMethod(obj, name, args, interp, line);
    if (typeof obj === 'boolean') {
      if (name === 'not') return !obj;
      if (name === 'and') return obj && a0;
      if (name === 'or') return obj || a0;
    }
    if (Array.isArray(obj)) return listMethod(obj, name, args, interp, line);
    if (obj instanceof Map) return mapMethod(obj, name, args, interp, line);
    if (obj instanceof Set) {
      switch (name) {
        case 'add': { const had = [...obj].some(x => keq(x, a0)); if (!had) obj.add(a0); return !had; }
        case 'remove': { for (const x of obj) if (keq(x, a0)) { obj.delete(x); return true; } return false; }
        case 'contains': return [...obj].some(x => keq(x, a0));
        case 'isEmpty': return obj.size === 0;
        case 'clear': obj.clear(); return undefined;
        case 'toList': return [...obj];
        default: return listMethod([...obj], name, args, interp, line);
      }
    }
    if (obj instanceof KRange) {
      if (name === 'contains') return obj.has(a0);
      if (name === 'random') { const arr = [...obj]; return arr[Math.floor(Math.random() * arr.length)]; }
      if (name === 'reversed') return new KRange(obj.exclusive ? obj.to - 1 : obj.to, obj.from, -obj.step);
      return listMethod([...obj], name, args, interp, line);
    }
    if (obj instanceof KPair && name === 'toList') return [obj.first, obj.second];
    return NF;
  }

  function stringMethod(s, name, args, interp, line) {
    const [a0, a1] = args;
    switch (name) {
      case 'isEmpty': return s.length === 0;
      case 'isNotEmpty': return s.length > 0;
      case 'isBlank': return s.trim().length === 0;
      case 'isNotBlank': return s.trim().length > 0;
      case 'isNullOrEmpty': return s.length === 0;
      case 'isNullOrBlank': return s.trim().length === 0;
      case 'trim': return s.trim();
      case 'trimStart': return s.replace(/^\s+/, '');
      case 'trimEnd': return s.replace(/\s+$/, '');
      case 'uppercase': case 'toUpperCase': return s.toUpperCase();
      case 'lowercase': case 'toLowerCase': return s.toLowerCase();
      case 'capitalize': return s.charAt(0).toUpperCase() + s.slice(1);
      case 'replaceFirstChar': { const r = interp.callFn(a0, [new KChar(s.charAt(0))]); return kStr(r) + s.slice(1); }
      case 'toInt': case 'toLong': case 'toShort': return toInt(s, line);
      case 'toIntOrNull': case 'toLongOrNull': return toInt(s, line, true);
      case 'toDouble': case 'toFloat': return toDouble(s, line);
      case 'toDoubleOrNull': case 'toFloatOrNull': return toDouble(s, line, true);
      case 'toBoolean': return s.toLowerCase() === 'true';
      case 'contains': return a1 === true ? s.toLowerCase().includes(kStr(a0).toLowerCase()) : s.includes(kStr(a0));
      case 'startsWith': return s.startsWith(kStr(a0));
      case 'endsWith': return s.endsWith(kStr(a0));
      case 'indexOf': return s.indexOf(kStr(a0));
      case 'lastIndexOf': return s.lastIndexOf(kStr(a0));
      case 'replace': return s.split(kStr(a0)).join(kStr(a1));
      case 'split': return s.split(kStr(a0));
      case 'lines': return s.split(/\r?\n/);
      case 'substring': {
        const st = num(a0), en = a1 === undefined ? s.length : num(a1);
        if (st < 0 || en > s.length || st > en) throw new KException('StringIndexOutOfBoundsException', `begin ${st}, end ${en}, length ${s.length}`, line);
        return s.substring(st, en);
      }
      case 'take': return s.slice(0, num(a0));
      case 'takeLast': return s.slice(Math.max(0, s.length - num(a0)));
      case 'drop': return s.slice(num(a0));
      case 'dropLast': return s.slice(0, Math.max(0, s.length - num(a0)));
      case 'reversed': return [...s].reverse().join('');
      case 'repeat': return s.repeat(num(a0));
      case 'padStart': return s.padStart(num(a0), a1 ? kStr(a1) : ' ');
      case 'padEnd': return s.padEnd(num(a0), a1 ? kStr(a1) : ' ');
      case 'format': return kFormat(s, args);
      case 'get': case 'elementAt': return new KChar(s[num(a0)]);
      case 'first': if (!s.length) throw new KException('NoSuchElementException', 'Char sequence is empty.', line); return new KChar(s[0]);
      case 'last': if (!s.length) throw new KException('NoSuchElementException', 'Char sequence is empty.', line); return new KChar(s[s.length - 1]);
      case 'firstOrNull': return s.length ? new KChar(s[0]) : null;
      case 'count': return args.length ? [...s].filter(c => interp.callFn(a0, [new KChar(c)])).length : s.length;
      case 'toCharArray': case 'toList': return [...s].map(c => new KChar(c));
      case 'ifEmpty': return s.length ? s : interp.callFn(a0, []);
      case 'ifBlank': return s.trim().length ? s : interp.callFn(a0, []);
      case 'orEmpty': return s;
      case 'equals': return a1 === true ? s.toLowerCase() === kStr(a0).toLowerCase() : s === a0;
      case 'compareTo': return s.localeCompare(kStr(a0));
      case 'matches': return new RegExp('^(?:' + (a0 && a0.source || kStr(a0)) + ')$').test(s);
      case 'plus': return s + kStr(a0);
      case 'filter': return [...s].filter(c => interp.callFn(a0, [new KChar(c)])).join('');
      case 'map': return [...s].map(c => interp.callFn(a0, [new KChar(c)]));
      case 'forEach': [...s].forEach(c => interp.callFn(a0, [new KChar(c)])); return undefined;
      case 'all': return [...s].every(c => interp.callFn(a0, [new KChar(c)]));
      case 'any': return args.length ? [...s].some(c => interp.callFn(a0, [new KChar(c)])) : s.length > 0;
      case 'removePrefix': return s.startsWith(kStr(a0)) ? s.slice(kStr(a0).length) : s;
      case 'removeSuffix': return s.endsWith(kStr(a0)) ? s.slice(0, -kStr(a0).length) : s;
      case 'subSequence': return s.substring(num(a0), num(a1));
      case 'toRegex': return new RegExp(s);
      case 'chars': return [...s].map(c => c.charCodeAt(0));
    }
    return NF;
  }

  function numberMethod(n, name, args, interp, line) {
    const f = n instanceof KFloat, v = num(n), a0 = args[0];
    switch (name) {
      case 'toInt': case 'toLong': case 'toShort': case 'toByte': return Math.trunc(v);
      case 'toDouble': case 'toFloat': return F(v);
      case 'toChar': return new KChar(String.fromCharCode(v));
      case 'roundToInt': case 'roundToLong': return Math.round(v);
      case 'coerceIn': return K.num(a0) > v ? a0 : (K.num(args[1]) < v ? args[1] : n);
      case 'coerceAtLeast': return v < num(a0) ? a0 : n;
      case 'coerceAtMost': return v > num(a0) ? a0 : n;
      case 'plus': return f || a0 instanceof KFloat ? F(v + num(a0)) : v + num(a0);
      case 'minus': return f || a0 instanceof KFloat ? F(v - num(a0)) : v - num(a0);
      case 'times': return f || a0 instanceof KFloat ? F(v * num(a0)) : v * num(a0);
      case 'div': return f || a0 instanceof KFloat ? F(v / num(a0)) : Math.trunc(v / num(a0));
      case 'rem': case 'mod': return f ? F(v % num(a0)) : v % num(a0);
      case 'pow': return F(Math.pow(v, num(a0)));
      case 'compareTo': return Math.sign(v - num(a0));
      case 'isNaN': return Number.isNaN(v);
      case 'until': return new KRange(v, num(a0), 1, true);
      case 'downTo': return new KRange(v, num(a0), -1);
      case 'rangeTo': return new KRange(v, num(a0));
      case 'inv': return ~v;
      case 'toBinaryString': return (v >>> 0).toString(2);
      case 'toHexString': return (v >>> 0).toString(16);
      case 'toString': return a0 !== undefined && !f ? v.toString(num(a0)) : kStr(n);
    }
    return NF;
  }

  function listMethod(list, name, args, interp, line) {
    const [a0, a1] = args;
    const fn = (...x) => interp.callFn(a0, x);
    const nonEmpty = () => { if (!list.length) throw new KException('NoSuchElementException', 'List is empty.', line); };
    switch (name) {
      case 'get': case 'elementAt': return interp.index(list, a0, line);
      case 'getOrNull': return list[num(a0)] ?? null;
      case 'getOrElse': return num(a0) >= 0 && num(a0) < list.length ? list[num(a0)] : interp.callFn(a1, [a0]);
      case 'set': list[num(a0)] = a1; return undefined;
      case 'isEmpty': return list.length === 0;
      case 'isNotEmpty': return list.length > 0;
      case 'isNullOrEmpty': return list.length === 0;
      case 'contains': return list.some(x => keq(x, a0));
      case 'containsAll': return a0.every(y => list.some(x => keq(x, y)));
      case 'indexOf': return list.findIndex(x => keq(x, a0));
      case 'lastIndexOf': { for (let i = list.length - 1; i >= 0; i--) if (keq(list[i], a0)) return i; return -1; }
      case 'first': if (args.length) { const r = list.find(x => fn(x)); if (r === undefined) throw new KException('NoSuchElementException', 'Collection contains no element matching the predicate.', line); return r; } nonEmpty(); return list[0];
      case 'last': if (args.length) { const r = [...list].reverse().find(x => fn(x)); if (r === undefined) throw new KException('NoSuchElementException', 'No element matching predicate', line); return r; } nonEmpty(); return list[list.length - 1];
      case 'firstOrNull': return args.length ? (list.find(x => fn(x)) ?? null) : (list[0] ?? null);
      case 'lastOrNull': return args.length ? ([...list].reverse().find(x => fn(x)) ?? null) : (list.length ? list[list.length - 1] : null);
      case 'find': return list.find(x => fn(x)) ?? null;
      case 'single': if (list.length !== 1) throw new KException('IllegalArgumentException', 'List has more than one element.', line); return list[0];
      case 'add': if (args.length === 2) list.splice(num(a0), 0, a1); else list.push(a0); return true;
      case 'addAll': list.push(...(a0 instanceof KRange ? [...a0] : a0)); return true;
      case 'remove': { const i = list.findIndex(x => keq(x, a0)); if (i >= 0) { list.splice(i, 1); return true; } return false; }
      case 'removeAt': { const i = num(a0); if (i < 0 || i >= list.length) throw new KException('IndexOutOfBoundsException', `Index: ${i}, Size: ${list.length}`, line); return list.splice(i, 1)[0]; }
      case 'removeFirst': nonEmpty(); return list.shift();
      case 'removeLast': nonEmpty(); return list.pop();
      case 'removeAll': case 'removeIf': { let ch = false; for (let i = list.length - 1; i >= 0; i--) if (Array.isArray(a0) ? a0.some(y => keq(y, list[i])) : fn(list[i])) { list.splice(i, 1); ch = true; } return ch; }
      case 'clear': list.length = 0; return undefined;
      case 'shuffle': for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; } return undefined;
      case 'shuffled': { const c = list.slice(); for (let i = c.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [c[i], c[j]] = [c[j], c[i]]; } return c; }
      case 'sort': list.sort(cmp); return undefined;
      case 'sortDescending': list.sort((x, y) => cmp(y, x)); return undefined;
      case 'sorted': return list.slice().sort(cmp);
      case 'sortedDescending': return list.slice().sort((x, y) => cmp(y, x));
      case 'sortedBy': return list.slice().sort((x, y) => cmp(fn(x), fn(y)));
      case 'sortedByDescending': return list.slice().sort((x, y) => cmp(fn(y), fn(x)));
      case 'sortBy': list.sort((x, y) => cmp(fn(x), fn(y))); return undefined;
      case 'reversed': case 'asReversed': return list.slice().reverse();
      case 'reverse': list.reverse(); return undefined;
      case 'forEach': list.forEach(x => fn(x)); return undefined;
      case 'forEachIndexed': list.forEach((x, i) => fn(i, x)); return undefined;
      case 'onEach': list.forEach(x => fn(x)); return list;
      case 'map': return list.map(x => fn(x));
      case 'mapIndexed': return list.map((x, i) => fn(i, x));
      case 'mapNotNull': return list.map(x => fn(x)).filter(x => x != null);
      case 'flatMap': return list.flatMap(x => fn(x));
      case 'flatten': return list.flat();
      case 'filter': return list.filter(x => fn(x));
      case 'filterNot': return list.filter(x => !fn(x));
      case 'filterIndexed': return list.filter((x, i) => fn(i, x));
      case 'filterNotNull': return list.filter(x => x != null);
      case 'filterIsInstance': return list;
      case 'any': return args.length ? list.some(x => fn(x)) : list.length > 0;
      case 'all': return list.every(x => fn(x));
      case 'none': return args.length ? !list.some(x => fn(x)) : list.length === 0;
      case 'count': return args.length ? list.filter(x => fn(x)).length : list.length;
      case 'sum': return list.some(x => x instanceof KFloat) ? F(list.reduce((s, x) => s + num(x), 0)) : list.reduce((s, x) => s + num(x), 0);
      case 'sumOf': { const r = list.map(x => fn(x)); return r.some(x => x instanceof KFloat) ? F(r.reduce((s, x) => s + num(x), 0)) : r.reduce((s, x) => s + num(x), 0); }
      case 'average': return F(list.length ? list.reduce((s, x) => s + num(x), 0) / list.length : NaN);
      case 'max': case 'maxOrNull': return list.length ? list.reduce((m, x) => (cmp(x, m) > 0 ? x : m)) : (name === 'max' ? (() => { throw new KException('NoSuchElementException', 'List is empty.', line); })() : null);
      case 'min': case 'minOrNull': return list.length ? list.reduce((m, x) => (cmp(x, m) < 0 ? x : m)) : (name === 'min' ? (() => { throw new KException('NoSuchElementException', 'List is empty.', line); })() : null);
      case 'maxBy': case 'maxByOrNull': return list.length ? list.reduce((m, x) => (cmp(fn(x), fn(m)) > 0 ? x : m)) : null;
      case 'minBy': case 'minByOrNull': return list.length ? list.reduce((m, x) => (cmp(fn(x), fn(m)) < 0 ? x : m)) : null;
      case 'joinToString': {
        let sep = ', ', tf = null;
        args.forEach(a => { if (typeof a === 'string') sep = a; else if (a instanceof K.KFn || typeof a === 'function') tf = a; });
        return list.map(x => kStr(tf ? interp.callFn(tf, [x]) : x)).join(sep);
      }
      case 'take': return list.slice(0, num(a0));
      case 'takeLast': return list.slice(Math.max(0, list.length - num(a0)));
      case 'drop': return list.slice(num(a0));
      case 'dropLast': return list.slice(0, Math.max(0, list.length - num(a0)));
      case 'subList': return list.slice(num(a0), num(a1));
      case 'distinct': return list.filter((x, i) => list.findIndex(y => keq(x, y)) === i);
      case 'random': nonEmpty(); return list[Math.floor(Math.random() * list.length)];
      case 'randomOrNull': return list.length ? list[Math.floor(Math.random() * list.length)] : null;
      case 'toMutableList': case 'toList': case 'toTypedArray': case 'toIntArray': return list.slice();
      case 'toSet': case 'toMutableSet': return new Set(list);
      case 'toMap': return new Map(list.map(p => [p.first, p.second]));
      case 'associateWith': return new Map(list.map(x => [x, fn(x)]));
      case 'associateBy': return new Map(list.map(x => [fn(x), x]));
      case 'groupBy': { const m = new Map(); list.forEach(x => { const k = fn(x); const key = [...m.keys()].find(q => keq(q, k)) ?? k; if (!m.has(key)) m.set(key, []); m.get(key).push(x); }); return m; }
      case 'chunked': { const out = []; for (let i = 0; i < list.length; i += num(a0)) out.push(list.slice(i, i + num(a0))); return out; }
      case 'zip': return list.slice(0, Math.min(list.length, a0.length)).map((x, i) => new KPair(x, a0[i]));
      case 'withIndex': return list.map((x, i) => ({ kGet: n => (n === 'index' ? i : n === 'value' ? x : NF), kComponent: j => (j === 0 ? i : x) }));
      case 'fold': return list.reduce((acc, x) => interp.callFn(a1, [acc, x]), a0);
      case 'reduce': nonEmpty(); return list.reduce((acc, x) => fn(acc, x));
      case 'plus': return list.concat(Array.isArray(a0) ? a0 : [a0]);
      case 'minus': return list.filter(x => !keq(x, a0));
      case 'partition': return new KPair(list.filter(x => fn(x)), list.filter(x => !fn(x)));
      case 'ifEmpty': return list.length ? list : interp.callFn(a0, []);
      case 'orEmpty': return list;
      case 'indexOfFirst': return list.findIndex(x => fn(x));
      case 'indexOfLast': { for (let i = list.length - 1; i >= 0; i--) if (fn(list[i])) return i; return -1; }
      case 'fill': list.fill(a0); return undefined;
      case 'copyOf': return list.slice();
      case 'iterator': { let i = 0; return { kCall: n => (n === 'hasNext' ? i < list.length : n === 'next' ? list[i++] : NF) }; }
    }
    return NF;
  }

  function mapMethod(m, name, args, interp, line) {
    const [a0, a1] = args;
    const key = k => interp.mapKey(m, k);
    switch (name) {
      case 'get': { const k = key(a0); return m.has(k) ? m.get(k) : null; }
      case 'getValue': { const k = key(a0); if (!m.has(k)) throw new KException('NoSuchElementException', `Key ${kStr(a0)} is missing in the map.`, line); return m.get(k); }
      case 'getOrDefault': { const k = key(a0); return m.has(k) ? m.get(k) : a1; }
      case 'getOrElse': { const k = key(a0); return m.has(k) ? m.get(k) : interp.callFn(a1, []); }
      case 'getOrPut': { const k = key(a0); if (!m.has(k)) m.set(k, interp.callFn(a1, [])); return m.get(k); }
      case 'put': case 'set': { const k = key(a0); const old = m.has(k) ? m.get(k) : null; m.set(k, a1); return old; }
      case 'putAll': (a0 instanceof Map ? [...a0] : a0.map(p => [p.first, p.second])).forEach(([k, v]) => m.set(key(k), v)); return undefined;
      case 'remove': { const k = key(a0); const old = m.has(k) ? m.get(k) : null; m.delete(k); return old; }
      case 'containsKey': return [...m.keys()].some(k => keq(k, a0));
      case 'containsValue': return [...m.values()].some(v => keq(v, a0));
      case 'isEmpty': return m.size === 0;
      case 'isNotEmpty': return m.size > 0;
      case 'clear': m.clear(); return undefined;
      case 'forEach': [...m].forEach(([k, v]) => interp.callFn(a0, [new K.KMapEntry(k, v)])); return undefined;
      case 'map': return [...m].map(([k, v]) => interp.callFn(a0, [new K.KMapEntry(k, v)]));
      case 'filter': return new Map([...m].filter(([k, v]) => interp.callFn(a0, [new K.KMapEntry(k, v)])));
      case 'toList': return [...m].map(([k, v]) => new KPair(k, v));
      case 'toMutableMap': return new Map(m);
      case 'count': return m.size;
    }
    return NF;
  }

  /* ---------- Funkcje globalne ---------- */
  function globalCall(name, args, interp, line) {
    const [a0, a1] = args;
    switch (name) {
      case 'listOf': case 'mutableListOf': case 'arrayListOf': case 'arrayOf': case 'intArrayOf': case 'doubleArrayOf': case 'listOfNotNull': case 'charArrayOf': case 'booleanArrayOf':
        return name === 'listOfNotNull' ? args.filter(x => x != null) : args.slice();
      case 'emptyList': case 'emptyArray': return [];
      case 'setOf': case 'mutableSetOf': case 'hashSetOf': return new Set(args);
      case 'mapOf': case 'mutableMapOf': case 'hashMapOf': case 'linkedMapOf': return new Map(args.map(p => [p.first, p.second]));
      case 'emptyMap': return new Map();
      case 'List': case 'MutableList': case 'Array': case 'IntArray': {
        const n = num(a0);
        return Array.from({ length: n }, (_, i) => (a1 ? interp.callFn(a1, [i]) : 0));
      }
      case 'Pair': return new KPair(a0, a1);
      case 'repeat': for (let i = 0; i < num(a0); i++) interp.callFn(a1, [i]); return undefined;
      case 'maxOf': return args.reduce((m, x) => (cmp(x, m) > 0 ? x : m));
      case 'minOf': return args.reduce((m, x) => (cmp(x, m) < 0 ? x : m));
      case 'abs': return a0 instanceof KFloat ? F(Math.abs(a0.v)) : Math.abs(a0);
      case 'sqrt': return F(Math.sqrt(num(a0)));
      case 'pow': return F(Math.pow(num(a0), num(a1)));
      case 'round': return F(Math.round(num(a0)));
      case 'floor': return F(Math.floor(num(a0)));
      case 'ceil': return F(Math.ceil(num(a0)));
      case 'sin': return F(Math.sin(num(a0)));
      case 'cos': return F(Math.cos(num(a0)));
      case 'atan2': return F(Math.atan2(num(a0), num(a1)));
      case 'require': case 'check':
        if (!a0) throw new KException(name === 'require' ? 'IllegalArgumentException' : 'IllegalStateException', a1 ? kStr(interp.callFn(a1, [])) : 'Failed requirement.', line);
        return undefined;
      case 'error': throw new KException('IllegalStateException', kStr(a0), line);
      case 'TODO': throw new KException('NotImplementedError', 'An operation is not implemented' + (a0 ? ': ' + kStr(a0) : '.'), line);
      case 'with': return interp.callWithReceiver(a1, a0, []);
      case 'run': return interp.callFn(a0, []);
      case 'buildString': { const sb = stringBuilder(''); interp.callWithReceiver(a0, sb, []); return sb.value; }
      case 'StringBuilder': return stringBuilder(a0 != null ? kStr(a0) : '');
      case 'lazy': return { lazyFn: a0, lazy: true };
      case 'Regex': return new RegExp(kStr(a0));
      case 'Exception': case 'RuntimeException': case 'IllegalStateException': case 'IllegalArgumentException': case 'Throwable':
        return { excType: name, excMessage: a0 != null ? kStr(a0) : null, kGet: n => (n === 'message' ? (a0 != null ? kStr(a0) : null) : NF) };
    }
    return NF;
  }

  function stringBuilder(init) {
    const sb = {
      value: init,
      kType: 'StringBuilder',
      kGet(n) { return n === 'length' ? sb.value.length : NF; },
      kCall(n, args) {
        switch (n) {
          case 'append': sb.value += kStr(args[0]); return sb;
          case 'appendLine': sb.value += (args.length ? kStr(args[0]) : '') + '\n'; return sb;
          case 'insert': sb.value = sb.value.slice(0, num(args[0])) + kStr(args[1]) + sb.value.slice(num(args[0])); return sb;
          case 'clear': case 'setLength': sb.value = ''; return sb;
          case 'reverse': sb.value = [...sb.value].reverse().join(''); return sb;
          case 'toString': return sb.value;
          case 'isEmpty': return sb.value.length === 0;
        }
        return NF;
      },
      kToString() { return sb.value; }
    };
    return sb;
  }

  K.stdlib = { member, method, globalCall, toInt, toDouble };
})();
