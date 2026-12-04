/*
 * emulator/kotlinAsync.js – korutyny i komponenty architektury w symulatorze.
 *
 * Interpreter jest synchroniczny (drzewo AST), więc korutyny wykonuje osobny, asynchroniczny
 * „wykonawca” (execA/evalA), który przechodzi te same węzły AST z użyciem async/await.
 * Zawieszenie (delay, withContext, await, collect, wywołanie suspend fun) zamienia się na await,
 * a wszystko, co nie wymaga zawieszenia, wykonuje zwykły interpreter – szybko i z tą samą semantyką.
 *
 * Obsługiwane: lifecycleScope/viewModelScope/GlobalScope/MainScope/CoroutineScope.launch, async/await,
 * delay, withContext, repeat/for/while z delay, suspend fun, Job.cancel/isActive/join,
 * ViewModel + by viewModels(), MutableLiveData/observe, MutableStateFlow/StateFlow/collect, flow { emit }.
 */
(function () {
  'use strict';
  const CC = window.CC;
  const K = CC.kotlin;
  const { NF, KException, KFn, KObject, kStr, keq, num, ReturnSignal, BreakSignal, ContinueSignal, truthy, hasMod } = K;
  const Scope = K.Scope;
  const S = K.stdlib;

  class CancelSignal { constructor() { this.cancelled = true; } }
  const SUSPEND_NAMES = new Set(['delay', 'withContext', 'emit', 'yield', 'awaitAll', 'joinAll', 'coroutineScope', 'supervisorScope', 'withTimeout', 'withTimeoutOrNull', 'await', 'join', 'collect', 'collectLatest', 'first', 'emitAll']);
  const isFn = v => v instanceof KFn || typeof v === 'function';

  /* ---------- Job / Deferred ---------- */
  let jobSeq = 0;
  class Job {
    constructor(interp, owner, parent) {
      this.id = ++jobSeq; this.interp = interp; this.owner = owner || null; this.parent = parent || null;
      this.active = true; this.done = false; this.cancelledFlag = false; this.children = new Set(); this.kType = 'Job';
      this.handlers = [];
      this.promise = new Promise(res => { this.resolve = res; });
      if (parent) parent.children.add(this);
    }
    cancel() {
      if (!this.active) return;
      this.active = false; this.cancelledFlag = true;
      this.children.forEach(c => c.cancel());
      (this.timers || []).forEach(t => clearTimeout(t));
      this.finish();
    }
    finish(value) {
      if (this.done) return;
      this.done = true; this.active = false; this.value = value;
      this.resolve(value);
      this.handlers.forEach(h => { try { this.interp.callFn(h, [null]); } catch (e) { /* ignoruj */ } });
    }
    kGet(n) {
      switch (n) {
        case 'isActive': return this.active;
        case 'isCompleted': return this.done;
        case 'isCancelled': return this.cancelledFlag;
        case 'children': return [...this.children];
      }
      return NF;
    }
    kCall(n, a) {
      switch (n) {
        case 'cancel': case 'cancelChildren': if (n === 'cancel') this.cancel(); else this.children.forEach(c => c.cancel()); return undefined;
        case 'start': return true;
        case 'invokeOnCompletion': this.handlers.push(a[0]); if (this.done) this.interp.callFn(a[0], [null]); return undefined;
        case 'join': return undefined; // w kodzie synchronicznym – nic nie czeka
        case 'await': case 'getCompleted':
          if (this.done) return this.value;
          throw new KException('IllegalStateException', 'await() can only be called from a coroutine (inside launch { })');
        case 'cancelAndJoin': this.cancel(); return undefined;
      }
      return NF;
    }
    kIs(t) { return t === 'Job' || (t === 'Deferred' && this.deferred); }
    kToString() { return `${this.deferred ? 'DeferredCoroutine' : 'StandaloneCoroutine'}{${this.done ? (this.cancelledFlag ? 'Cancelled' : 'Completed') : 'Active'}}@${this.id.toString(16)}`; }
  }

  /** Zakres korutyn (CoroutineScope) – obiekt hosta z launch/async. */
  function coroutineScope(interp, name, owner, job) {
    const sc = {
      kType: 'CoroutineScope', scopeName: name, job: job || null,
      kGet(n) {
        if (n === 'isActive') return sc.job ? sc.job.active : true;
        if (n === 'coroutineContext') return { kType: 'CoroutineContext', kGet: m => (m === 'job' ? sc.job : NF), kCall: m => (m === 'cancel' && sc.job ? sc.job.cancel() : NF) };
        return NF;
      },
      kCall(n, a) {
        const fn = a[a.length - 1];
        switch (n) {
          case 'launch': case 'launchWhenStarted': case 'launchWhenResumed': case 'launchWhenCreated': return interp.launchCoroutine(fn, owner, sc.job);
          case 'async': return interp.launchCoroutine(fn, owner, sc.job, true);
          case 'cancel': if (sc.job) sc.job.cancel(); (sc.ownJobs || []).forEach(j => j.cancel()); return undefined;
        }
        return NF;
      }
    };
    return sc;
  }

  /* ---------- LiveData / StateFlow / Flow ---------- */
  class LiveData {
    constructor(interp, init, has) { this.interp = interp; this.v = init; this.has = has; this.obs = []; this.kType = 'MutableLiveData'; this.isKotlinValue = true; }
    set(v) { this.v = v; this.has = true; this.obs.slice().forEach(o => this.notify(o)); }
    notify(o) {
      const it = this.interp;
      const run = () => (isFn(o) ? it.callFn(o, [this.v]) : it.callMethod(o, 'onChanged', [this.v]));
      if (it.rt.guard) it.rt.guard(run); else run();
    }
    kGet(n) { return n === 'value' ? (this.has ? this.v : null) : NF; }
    kSet(n, v) { if (n === 'value') { this.set(v); return true; } return NF; }
    kCall(n, a) {
      switch (n) {
        case 'setValue': this.set(a[0]); return undefined;
        case 'postValue': this.interp.rt.timeout(() => this.set(a[0]), 0); return undefined;
        case 'getValue': return this.has ? this.v : null;
        case 'observe': case 'observeForever': { const o = a[a.length - 1]; this.obs.push(o); if (this.has) this.notify(o); return undefined; }
        case 'removeObserver': this.obs = this.obs.filter(o => o !== a[0]); return undefined;
        case 'removeObservers': this.obs = []; return undefined;
        case 'hasObservers': return this.obs.length > 0;
        case 'map': { const d = new LiveData(this.interp, undefined, false); const f = a[0]; this.obs.push(v => d.set(this.interp.callFn(f, [v]))); if (this.has) d.set(this.interp.callFn(f, [this.v])); return d; }
      }
      return NF;
    }
    kIs(t) { return /LiveData$/.test(t); }
  }

  class StateFlow {
    constructor(interp, init, shared) { this.interp = interp; this.v = init; this.shared = !!shared; this.subs = new Set(); this.kType = shared ? 'MutableSharedFlow' : 'MutableStateFlow'; this.isKotlinValue = true; }
    set(v) {
      if (!this.shared && keq(this.v, v) && typeof v !== 'object') return;
      this.v = v;
      this.subs.forEach(s => s(v));
    }
    kGet(n) { return n === 'value' ? this.v : n === 'replayCache' ? (this.v === undefined ? [] : [this.v]) : n === 'subscriptionCount' ? this.subs.size : NF; }
    kSet(n, v) { if (n === 'value') { this.set(v); return true; } return NF; }
    kCall(n, a) {
      const it = this.interp;
      switch (n) {
        case 'asStateFlow': case 'asSharedFlow': case 'asFlow': return this;
        case 'update': this.set(it.callFn(a[0], [this.v])); return undefined;
        case 'updateAndGet': this.set(it.callFn(a[0], [this.v])); return this.v;
        case 'getAndUpdate': { const o = this.v; this.set(it.callFn(a[0], [this.v])); return o; }
        case 'emit': case 'tryEmit': this.set(a[0]); return n === 'tryEmit' ? true : undefined;
        case 'compareAndSet': if (keq(this.v, a[0])) { this.set(a[1]); return true; } return false;
        case 'collect': case 'collectLatest': {
          // w kodzie synchronicznym: subskrypcja (jak launch { flow.collect { } })
          const f = a[a.length - 1];
          const call = v => it.rt.guard ? it.rt.guard(() => it.callFn(f, [v])) : it.callFn(f, [v]);
          this.subs.add(call);
          if (!this.shared) call(this.v);
          return undefined;
        }
        case 'launchIn': return undefined;
        case 'map': case 'filter': case 'onEach': case 'take': case 'distinctUntilChanged': return new ColdFlow(it, null, this).op(n, a);
      }
      return NF;
    }
    /** collect w korutynie – nigdy się nie kończy (jak w Kotlinie), aż do anulowania. */
    async collectA(fn, job, ex) {
      const queue = [];
      let wake = null;
      const sub = v => { queue.push(v); if (wake) { const w = wake; wake = null; w(); } };
      this.subs.add(sub);
      try {
        if (!this.shared) queue.push(this.v);
        for (;;) {
          while (queue.length) { await ex.callLambdaA(fn, [queue.shift()], job); }
          await new Promise(res => { wake = res; job.wakers = (job.wakers || []).concat(res); });
          if (!job.active) throw new CancelSignal();
        }
      } finally { this.subs.delete(sub); }
    }
    kIs(t) { return /(Flow)$/.test(t); }
  }

  /** flow { emit(x) } – zimny strumień; operatory map/filter/onEach/take. */
  class ColdFlow {
    constructor(interp, block, source, ops) { this.interp = interp; this.block = block; this.source = source; this.ops = ops || []; this.kType = 'Flow'; this.isKotlinValue = true; }
    op(n, a) { return new ColdFlow(this.interp, this.block, this.source, this.ops.concat([{ n, f: a[0] }])); }
    kGet() { return NF; }
    kCall(n, a) {
      const it = this.interp;
      switch (n) {
        case 'map': case 'filter': case 'onEach': case 'take': case 'distinctUntilChanged': case 'filterNotNull': return this.op(n, a);
        case 'flowOn': case 'catch': case 'buffer': case 'conflate': return this;
        case 'collect': case 'collectLatest': case 'launchIn': {
          // poza korutyną – uruchom jako nową korutynę
          const f = n === 'launchIn' ? null : a[a.length - 1];
          return it.launchCoroutine(new KFn([], { body: [] }, it.globals, null, { isLambda: true, nativeAsync: async (job, ex) => this.collectA(f, job, ex) }), null, null);
        }
        case 'stateIn': case 'asLiveData': return NF;
      }
      return NF;
    }
    async collectA(fn, job, ex) {
      const it = this.interp;
      let count = 0;
      const prev = { set: false, v: undefined };
      const take = this.ops.find(o => o.n === 'take');
      const limit = take ? num(take.f) : Infinity;
      const deliver = async v => {
        for (const o of this.ops) {
          if (o.n === 'map') v = await ex.callLambdaA(o.f, [v], job);
          else if (o.n === 'filter') { if (!truthy(await ex.callLambdaA(o.f, [v], job))) return; }
          else if (o.n === 'filterNotNull') { if (v == null) return; }
          else if (o.n === 'onEach') await ex.callLambdaA(o.f, [v], job);
          else if (o.n === 'distinctUntilChanged') { if (prev.set && keq(prev.v, v)) return; prev.set = true; prev.v = v; }
        }
        if (count >= limit) return;
        count++;
        if (fn) await ex.callLambdaA(fn, [v], job);
        if (count >= limit) throw new FlowDone();
      };
      try {
        if (this.values) { for (const v of this.values) await deliver(v); return undefined; }
        if (this.source) return await this.source.collectA(v => deliver(v), job, { callLambdaA: async (f, args) => f(...args) });
        const collector = { kType: 'FlowCollector', flowEmit: deliver, kGet: () => NF, kCall: (n2, a2) => (n2 === 'emit' ? deliver(a2[0]) : NF) };
        await ex.callLambdaA(this.block, [], job, collector);
      } catch (e) { if (!(e instanceof FlowDone)) throw e; }
      return undefined;
    }
    kIs(t) { return /Flow$/.test(t); }
  }
  class FlowDone { }

  /* ---------- Wykonawca asynchroniczny ---------- */
  const needCache = new WeakMap();
  class AsyncExec {
    constructor(interp) { this.i = interp; }

    /** Czy węzeł zawiera wywołanie zawieszające (wtedy trzeba go wykonać asynchronicznie). */
    needs(node) {
      if (!node || typeof node !== 'object') return false;
      if (needCache.has(node)) return needCache.get(node);
      needCache.set(node, false);
      let r = false;
      if (node.k === 'Call') {
        const c = node.callee;
        const name = c && (c.k === 'Name' || c.k === 'Member') ? c.name : null;
        if (name && (SUSPEND_NAMES.has(name) || this.i.suspendNames.has(name) || name === 'repeat' || name === 'forEach' || name === 'run' || name === 'let' || name === 'also' || name === 'apply' || name === 'with')) {
          r = SUSPEND_NAMES.has(name) || this.i.suspendNames.has(name) ? true : this.childNeeds(node);
        } else r = this.childNeeds(node, true);
      } else if (node.k === 'Lambda' || node.k === 'Fun' || node.k === 'Class' || node.k === 'ObjectExpr') r = false;
      else r = this.childNeeds(node);
      needCache.set(node, r);
      return r;
    }
    childNeeds(node, skipLambdas) {
      for (const key in node) {
        if (key === 'line' || key === 'k') continue;
        const v = node[key];
        if (Array.isArray(v)) { for (const x of v) if (x && typeof x === 'object' && this.childNeedsVal(x, skipLambdas)) return true; }
        else if (v && typeof v === 'object' && this.childNeedsVal(v, skipLambdas)) return true;
      }
      return false;
    }
    childNeedsVal(x, skipLambdas) {
      if (x.k === 'Lambda') return skipLambdas ? false : this.needs(x.body);
      if (x.value && x.value.k === 'Lambda' && !x.k) return skipLambdas ? false : this.needs(x.value.body); // argument wywołania
      if (x.k) return this.needs(x);
      if (x.body && Array.isArray(x.body)) return x.body.some(s => this.needs(s));
      if (x.value && typeof x.value === 'object') return this.needs(x.value);
      if (x.expr && typeof x.expr === 'object') return this.needs(x.expr);
      return false;
    }

    check(job) {
      if (!job.active) throw new CancelSignal();
      const rt = this.i.rt;
      if (rt.running === false) { job.cancel(); throw new CancelSignal(); }
      if (job.owner && rt.stack && !rt.stack.includes(job.owner)) { job.cancel(); throw new CancelSignal(); }
    }

    sleep(job, ms) {
      const rt = this.i.rt;
      if (rt.scheduleRelayout) rt.scheduleRelayout();
      return new Promise(res => {
        const t = rt.timeout(res, Math.max(0, ms));
        job.timers = (job.timers || []).concat(t);
        job.wakers = (job.wakers || []).concat(res);
      }).then(() => { this.check(job); this.i.steps = 0; });
    }

    async execBlockA(block, scope, asValue, job) {
      let last;
      for (const st of block.body || []) last = await this.execA(st, scope, job);
      return asValue ? last : undefined;
    }

    async execA(st, scope, job) {
      this.check(job);
      if (!this.needs(st)) return this.i.exec(st, scope);
      const i = this.i;
      switch (st.k) {
        case 'ExprStmt': return this.evalA(st.expr, scope, job);
        case 'Prop': {
          let v = st.init ? await this.evalA(st.init, scope, job) : undefined;
          scope.define(st.name, v, st.mutable);
          return undefined;
        }
        case 'Destructure': {
          const v = await this.evalA(st.value, scope, job);
          st.names.forEach((n, k) => scope.define(n, i.component(v, k), false));
          return undefined;
        }
        case 'Assign': {
          const v = await this.evalA(st.value, scope, job);
          i.assign(Object.assign({}, st, { value: { k: 'Const', v } }), scope);
          return undefined;
        }
        case 'Return': throw new ReturnSignal(st.value ? await this.evalA(st.value, scope, job) : undefined);
        case 'Throw': return i.exec(st, scope);
        case 'While':
          while (truthy(await this.evalA(st.cond, scope, job), st.line)) {
            try { await this.execBlockA(st.body, new Scope(scope), false, job); } catch (s) { if (!this.loopSig(s, st.label)) throw s; if (s instanceof BreakSignal) break; }
            await this.tick(job);
          }
          return undefined;
        case 'DoWhile':
          do {
            try { await this.execBlockA(st.body, new Scope(scope), false, job); } catch (s) { if (!this.loopSig(s, st.label)) throw s; if (s instanceof BreakSignal) break; }
            await this.tick(job);
          } while (truthy(await this.evalA(st.cond, scope, job), st.line));
          return undefined;
        case 'For': {
          const it = i.iterable(await this.evalA(st.iter, scope, job), st.line);
          for (const v of it) {
            const s2 = new Scope(scope);
            if (st.names.length === 1) s2.define(st.names[0], v, false);
            else st.names.forEach((n, k) => s2.define(n, i.component(v, k), false));
            try { await this.execBlockA(st.body, s2, false, job); } catch (s) { if (!this.loopSig(s, st.label)) throw s; if (s instanceof BreakSignal) break; }
          }
          return undefined;
        }
        default: return this.evalA(st, scope, job);
      }
    }

    loopSig(s, label) { return (s instanceof BreakSignal || s instanceof ContinueSignal) && (!s.label || s.label === label); }

    /** Ochrona przed pętlą bez delay – co jakiś czas oddaj sterowanie przeglądarce. */
    async tick(job) {
      if (++this.ticks % 2000 === 0) await this.sleep(job, 0);
    }

    async evalA(e, scope, job) {
      if (!this.needs(e)) return this.i.eval(e, scope);
      const i = this.i;
      switch (e.k) {
        case 'Call': return this.callA(e, scope, job);
        case 'Bin': {
          if (e.op === '&&') return truthy(await this.evalA(e.left, scope, job)) && truthy(await this.evalA(e.right, scope, job));
          if (e.op === '||') return truthy(await this.evalA(e.left, scope, job)) || truthy(await this.evalA(e.right, scope, job));
          const l = await this.evalA(e.left, scope, job);
          if (e.op === '?:') return l != null ? l : this.evalA(e.right, scope, job);
          return i.binary(e.op, l, await this.evalA(e.right, scope, job), e.line);
        }
        case 'If': {
          const c = truthy(await this.evalA(e.cond, scope, job), e.line);
          if (c) return this.execBlockA(e.then, new Scope(scope), true, job);
          if (e.els) return this.execBlockA(e.els, new Scope(scope), true, job);
          return undefined;
        }
        case 'When': {
          const s2 = new Scope(scope);
          const subj = e.subject ? await this.evalA(e.subject, scope, job) : undefined;
          if (e.bind) s2.define(e.bind, subj, false);
          for (const c of e.cases) {
            let hit = c.isElse;
            if (!hit) for (const cond of c.conds) {
              if (cond.in !== undefined) hit = i.contains(i.eval(cond.in, s2), subj, e.line) !== !!cond.neg;
              else if (cond.is) hit = i.isType(subj, cond.is) !== !!cond.neg;
              else { const v = await this.evalA(cond.expr, s2, job); hit = e.subject ? keq(subj, v) : truthy(v, e.line); }
              if (hit) break;
            }
            if (hit) return this.execBlockA(c.body, new Scope(s2), true, job);
          }
          return undefined;
        }
        case 'Block': return this.execBlockA(e, new Scope(scope), true, job);
        case 'Member': {
          const o = await this.evalA(e.obj, scope, job);
          if (o == null && e.safe) return null;
          return i.getMember(o, e.name, e.line);
        }
        case 'NotNull': { const v = await this.evalA(e.value, scope, job); if (v == null) throw new KException('NullPointerException', 'Value was null (!! operator)', e.line); return v; }
        case 'Try': {
          try {
            return await this.execBlockA(e.body, new Scope(scope), true, job);
          } catch (ex) {
            if (!(ex instanceof KException)) throw ex;
            const c = e.catches.find(c => /^(Exception|Throwable|RuntimeException)$/.test(c.type) || c.type === ex.type || ex.type.endsWith(c.type));
            if (!c) throw ex;
            const s2 = new Scope(scope);
            s2.define(c.name, { excType: ex.type, excMessage: ex.message, kGet: n => (n === 'message' || n === 'localizedMessage' ? ex.message : NF), kCall: () => NF });
            return this.execBlockA(c.body, s2, true, job);
          } finally {
            if (e.fin) await this.execBlockA(e.fin, new Scope(scope), false, job);
          }
        }
        case 'Unary': { const v = await this.evalA(e.value, scope, job); return i.eval({ k: 'Unary', op: e.op, value: { k: 'Const', v }, line: e.line }, scope); }
        case 'Str': return i.eval(e, scope);
        default:
          if (['Prop', 'Assign', 'Return', 'For', 'While', 'DoWhile', 'ExprStmt', 'Destructure'].includes(e.k)) return this.execA(e, scope, job);
          return i.eval(e, scope);
      }
    }

    async argsA(args, scope, job) {
      const out = [];
      for (const a of args) {
        const v = a.value && a.value.k === 'Lambda' ? this.i.eval(a.value, scope) : await this.evalA(a.value, scope, job);
        if (a.spread && v && v[Symbol.iterator] && typeof v !== 'string') out.push(...v); else out.push(v);
      }
      return out;
    }

    lambdaOf(args, vals) { return vals[vals.length - 1]; }

    async callA(e, scope, job) {
      const i = this.i;
      const c = e.callee;
      if (c.k === 'Name') {
        const name = c.name;
        // lokalne zmienne (lambda) mają pierwszeństwo
        const local = scope.lookup(name);
        if (!local) {
          switch (name) {
            case 'delay': { const [ms] = await this.argsA(e.args, scope, job); await this.sleep(job, num(ms)); return undefined; }
            case 'yield': await this.sleep(job, 0); return undefined;
            case 'withContext': case 'coroutineScope': case 'supervisorScope': case 'withTimeout': case 'withTimeoutOrNull': case 'runBlocking': {
              const vals = await this.argsA(e.args, scope, job);
              const fn = this.lambdaOf(e.args, vals);
              if (name.startsWith('withTimeout')) {
                const ms = num(vals[0]);
                const child = new Job(i, job.owner, job);
                let timedOut = false;
                const t = i.rt.timeout(() => { timedOut = true; child.cancel(); (child.wakers || []).forEach(w => w()); }, ms);
                try { const r = await this.callLambdaA(fn, [], child, coroutineScope(i, 'timeout', job.owner, child)); clearTimeout(t); return r; } catch (x) {
                  if (timedOut && x instanceof CancelSignal) { if (name === 'withTimeoutOrNull') return null; throw new KException('TimeoutCancellationException', `Timed out waiting for ${ms} ms`, e.line); }
                  throw x;
                }
              }
              return this.callLambdaA(fn, [], job, coroutineScope(i, name, job.owner, job));
            }
            case 'repeat': {
              const vals = await this.argsA(e.args, scope, job);
              const n = num(vals[0]), fn = vals[1];
              for (let k = 0; k < n; k++) await this.callLambdaA(fn, [k], job);
              return undefined;
            }
            case 'launch': case 'async': {
              const vals = await this.argsA(e.args, scope, job);
              return i.launchCoroutine(vals[vals.length - 1], job.owner, job, name === 'async');
            }
            case 'awaitAll': case 'joinAll': {
              const vals = await this.argsA(e.args, scope, job);
              const list = vals.length === 1 && Array.isArray(vals[0]) ? vals[0] : vals;
              const res = await Promise.all(list.map(d => d.promise));
              this.check(job);
              return name === 'awaitAll' ? res : undefined;
            }
            case 'emit': case 'emitAll': {
              const [v] = await this.argsA(e.args, scope, job);
              for (let sc = scope; sc; sc = sc.parent) if (sc.thisObj && sc.thisObj.flowEmit) { await sc.thisObj.flowEmit(v); return undefined; }
              break;
            }
          }
          // suspend fun – metoda this / funkcja najwyższego poziomu
          if (i.suspendNames.has(name)) {
            for (let sc = scope; sc; sc = sc.parent) {
              const self = sc.thisObj;
              if (self instanceof KObject) {
                const f = i.findFun(self.cls, name, e.args.length);
                if (f && hasMod(f.mods, 'suspend')) return this.callDeclA(f, self, await this.argsA(e.args, scope, job), job, e);
              }
            }
            const f = i.topFuns.get(name);
            if (f && hasMod(f.mods, 'suspend')) return this.callDeclA(f, null, await this.argsA(e.args, scope, job), job, e);
          }
        }
        // lambda z odbiorcą: run { }, with(x) { } zawierające delay
        if (['run', 'with', 'let', 'also', 'apply'].includes(name) && !local) {
          const vals = await this.argsA(e.args, scope, job);
          if (name === 'run') return this.callLambdaA(vals[0], [], job);
          if (name === 'with') return this.callLambdaA(vals[1], [], job, vals[0]);
        }
      } else if (c.k === 'Member') {
        const name = c.name;
        if (['await', 'join', 'collect', 'collectLatest', 'forEach', 'forEachIndexed', 'let', 'also', 'apply', 'run', 'first', 'cancelAndJoin'].includes(name) || i.suspendNames.has(name)) {
          const obj = await this.evalA(c.obj, scope, job);
          if (obj == null && c.safe) return null;
          const vals = await this.argsA(e.args, scope, job);
          if ((name === 'await' || name === 'join' || name === 'cancelAndJoin') && obj instanceof Job) {
            if (name === 'cancelAndJoin') obj.cancel();
            const r = await obj.promise;
            this.check(job);
            if (obj.error) throw obj.error;
            return name === 'await' ? r : undefined;
          }
          if ((name === 'collect' || name === 'collectLatest') && obj && obj.collectA) return obj.collectA(vals[vals.length - 1], job, this);
          if (name === 'first' && obj instanceof StateFlow && !vals.length) return obj.v;
          if ((name === 'forEach' || name === 'forEachIndexed') && obj && obj[Symbol.iterator] && typeof obj !== 'string') {
            let k = 0;
            for (const x of (obj instanceof Map ? [...obj].map(([a, b]) => new K.KMapEntry(a, b)) : obj)) {
              await this.callLambdaA(vals[0], name === 'forEach' ? [x] : [k, x], job); k++;
            }
            return undefined;
          }
          if (name === 'let' || name === 'also') { const r = await this.callLambdaA(vals[0], [obj], job); return name === 'let' ? r : obj; }
          if (name === 'apply' || name === 'run') { const r = await this.callLambdaA(vals[0], [], job, obj); return name === 'run' ? r : obj; }
          if (obj instanceof KObject) {
            const f = i.findFun(obj.cls, name, vals.length);
            if (f && hasMod(f.mods, 'suspend')) return this.callDeclA(f, obj, vals, job, e);
          }
          const r = i.callMethod(obj, name, vals, e.line, e.args, c.targs);
          return r && typeof r.then === 'function' ? await r : r;
        }
      }
      // ogólny przypadek: policz argumenty asynchronicznie i wywołaj zwykły interpreter
      const vals = await this.argsA(e.args, scope, job);
      let callee = c;
      if (c.k === 'Member' && this.needs(c.obj)) callee = Object.assign({}, c, { obj: { k: 'Const', v: await this.evalA(c.obj, scope, job) } });
      const e2 = Object.assign({}, e, { callee, args: e.args.map((a, k) => ({ name: a.name, value: { k: 'Const', v: vals[k] } })) });
      const r = i.eval(e2, scope);
      return r && typeof r.then === 'function' ? await r : r;
    }

    async callLambdaA(fn, args, job, receiver) {
      const i = this.i;
      if (typeof fn === 'function') return fn(...args);
      if (!(fn instanceof KFn)) return i.callFn(fn, args);
      if (fn.nativeAsync) return fn.nativeAsync(job, this);
      if (!fn.isLambda) {
        if (fn.decl && hasMod(fn.decl.mods, 'suspend')) return this.callDeclA(fn.decl, fn.thisObj, args, job);
        return i.callFn(fn, args);
      }
      const scope = new Scope(receiver !== undefined ? new Scope(fn.closure, receiver) : fn.closure, receiver !== undefined ? receiver : fn.thisObj);
      if (fn.params == null) scope.define('it', args[0], false);
      else fn.params.forEach((p, k) => {
        if (typeof p === 'object' && p.destructure) p.destructure.forEach((n, j) => scope.define(n, i.component(args[k], j), false));
        else if (p !== '_') scope.define(p, args[k], false);
      });
      try { return await this.execBlockA(fn.body, scope, true, job); } catch (s) { if (s instanceof ReturnSignal) return s.value; throw s; }
    }

    async callDeclA(f, self, args, job, e) {
      const i = this.i;
      const scope = new Scope(self ? (self.ctorScope || i.globals) : i.globals, self);
      if (f.owner) scope.ownerCls = f.owner;
      const vals = e && e.args ? i.namedArgs(f, e.args, args) : args;
      f.params.forEach((p, k) => {
        let v = vals[k];
        if (p.vararg) v = vals.slice(k);
        if (v === undefined && p.def) v = i.eval(p.def, scope);
        scope.define(p.name, v === undefined ? null : v);
      });
      try { await this.execBlockA(f.body, scope, false, job); return undefined; } catch (s) { if (s instanceof ReturnSignal) return s.value; throw s; }
    }
  }

  /* ---------- Rozszerzenie interpretera ---------- */
  const P = K.Interpreter.prototype;
  Object.defineProperty(P, 'suspendNames', {
    get() {
      if (!this._suspendNames || this._suspendVer !== this.topFuns.size + this.classes.size) {
        const set = new Set();
        this.topFuns.forEach(f => { if (hasMod(f.mods, 'suspend')) set.add(f.name); });
        this.classes.forEach(c => (c.funs || []).forEach(f => { if (hasMod(f.mods, 'suspend')) set.add(f.name); }));
        (this.extFuns || new Map()).forEach(list => list.forEach(f => { if (hasMod(f.mods, 'suspend')) set.add(f.name); }));
        this._suspendNames = set; this._suspendVer = this.topFuns.size + this.classes.size;
      }
      return this._suspendNames;
    }
  });

  /** Uruchamia korutynę; zwraca Job (lub Deferred dla async). */
  P.launchCoroutine = function (fn, owner, parent, deferred) {
    const job = new Job(this, owner, parent);
    if (deferred) { job.deferred = true; job.kType = 'Deferred'; }
    const ex = this.asyncExec || (this.asyncExec = new AsyncExec(this));
    ex.ticks = ex.ticks || 0;
    const rt = this.rt;
    const scopeObj = coroutineScope(this, 'launch', owner, job);
    (async () => {
      await Promise.resolve();
      try {
        ex.check(job);
        this.steps = 0;
        const r = await ex.callLambdaA(fn, [], job, scopeObj);
        if (rt.scheduleRelayout) rt.scheduleRelayout();
        job.finish(r);
      } catch (e) {
        if (e instanceof CancelSignal || e instanceof FlowDone) { job.finish(undefined); return; }
        job.error = e;
        job.finish(undefined);
        if (deferred) return; // błąd wyrzuci await()
        if (rt.running !== false && rt.crash) rt.crash(e); else if (!rt.crash) throw e;
      }
    })();
    return job;
  };

  /* ---------- Nazwy globalne i wywołania ---------- */
  const dispatchers = { kType: 'Dispatchers', kGet: n => ({ kType: 'CoroutineDispatcher', name: n, kToString: () => 'Dispatchers.' + n }), kCall: () => NF };
  const extraGlobal = K.stdlibExtra.global;
  K.stdlibExtra.global = function (name, interp, rt) {
    switch (name) {
      case 'Dispatchers': return dispatchers;
      case 'GlobalScope': return interp._globalScope || (interp._globalScope = coroutineScope(interp, 'GlobalScope', null, null));
      case 'viewModelScope': return interp._vmScope || (interp._vmScope = coroutineScope(interp, 'viewModelScope', null, null));
      case 'lifecycleScope': return coroutineScope(interp, 'lifecycleScope', rt.top ? rt.top() : null, null);
      case 'isActive': return true;
      case 'SharingStarted': return { kGet: n => n, kCall: () => 'WhileSubscribed' };
    }
    return extraGlobal(name, interp, rt);
  };
  const extraCall = S.globalCall;
  S.globalCall = function (name, args, interp, line) {
    switch (name) {
      case 'MutableLiveData': return new LiveData(interp, args[0], args.length > 0);
      case 'MutableStateFlow': return new StateFlow(interp, args[0], false);
      case 'MutableSharedFlow': return new StateFlow(interp, undefined, true);
      case 'flow': case 'channelFlow': return new ColdFlow(interp, args[args.length - 1]);
      case 'flowOf': { const f = new ColdFlow(interp, null); f.values = args; return f; }
      case 'MainScope': case 'CoroutineScope': return coroutineScope(interp, name, interp.rt.top ? interp.rt.top() : null, null);
      case 'Job': case 'SupervisorJob': return new Job(interp, null, null);
      case 'runBlocking': interp.launchCoroutine(args[args.length - 1], null, null); return undefined;
      case 'ViewModelProvider': return { kGet: () => NF, kCall: (n, a) => (n === 'get' && a[0] && a[0].classRef ? interp.rt.viewModel(interp.classes.get(a[0].classRef), interp) : NF) };
    }
    return extraCall(name, args, interp, line);
  };

  K.async = { Job, LiveData, StateFlow, ColdFlow, AsyncExec, coroutineScope, CancelSignal };
})();
