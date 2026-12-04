/*
 * emulator/androidRuntime.js – symulacja API Androida dla interpretera Kotlina.
 * Aktywności (cykl życia, stos, Intent), widoki (findViewById, ViewBinding), Toast, Snackbar, AlertDialog,
 * Handler/CountDownTimer, SharedPreferences, RecyclerView/ArrayAdapter, czujniki, wibracje, lokalizacja.
 */
(function () {
  'use strict';
  const CC = window.CC;
  const K = CC.kotlin;
  const { NF, KFloat, KFn, KObject, RRef, KException, kStr, keq, num, kFormat } = K;

  const camel = s => s.replace(/_([a-z0-9])/g, (m, c) => c.toUpperCase());
  const snake = s => s.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase();
  const isFn = v => v instanceof KFn || typeof v === 'function';
  const lcFirst = s => s.charAt(0).toLowerCase() + s.slice(1);

  /** Obiekt akceptujący dowolne wywołania (dla API bez znaczenia w symulacji). */
  function dummy(name) {
    const d = {
      kType: name || 'Object',
      kGet: () => d, kSet: () => true,
      kCall: (n, args) => (n === 'build' || n === 'apply' || n === 'commit') ? d : (args && args.length && isFn(args[args.length - 1]) ? d : d),
      kToString: () => name || 'Object'
    };
    return d;
  }

  function constants(map, extra) {
    return {
      kGet: n => (n in map ? map[n] : NF),
      kCall: (n, args, interp) => {
        if (extra && extra[n]) return extra[n](...args);
        if (/(Listener|Callback|Runnable|Watcher)$/.test(n) && isFn(args[args.length - 1])) return args[args.length - 1];
        return NF;
      }
    };
  }

  /* ===================================================================== */
  class AndroidRuntime {
    constructor(emu) {
      this.emu = emu;
      this.stack = [];
      this.timers = new Set();
      this.sensorListeners = [];
      this.locationListeners = [];
      this.running = false;
      this.relayoutPending = false;
    }

    log(level, tag, msg) { this.emu.log(level, tag, kStr(msg)); }

    /* ---------- Start / stop ---------- */
    start() {
      this.stop(true);
      this.interp = new K.Interpreter(this);
      const files = {};
      CC.project.kotlinFiles().forEach(p => { files[p] = CC.project.get(p); });
      const errors = this.interp.load(files);
      if (errors.length) {
        errors.forEach(e => this.log('E', 'Kotlin', `e: file:///${e.path}:${e.line} ${e.message}`));
        this.emu.buildFailed(errors);
        return false;
      }
      this.running = true;
      this.pkg = CC.project.data.pkg;
      this.log('I', 'ActivityManager', `Start proc ${this.pkg} for activity ${this.pkg}/.${CC.project.launcherActivity()}`);
      this.launchActivity(CC.project.launcherActivity(), null);
      return true;
    }

    stop(silent) {
      this.timers.forEach(t => clearTimeout(t));
      this.timers.clear();
      this.stack.forEach(a => a.screen && a.screen.remove());
      this.stack = [];
      this.sensorListeners = [];
      this.locationListeners = [];
      if (this.running && !silent) this.log('I', 'ActivityManager', `Process ${this.pkg} has died`);
      this.running = false;
    }

    timeout(fn, ms) {
      const id = setTimeout(() => { this.timers.delete(id); if (this.running) fn(); }, Math.max(0, num(ms) || 0));
      this.timers.add(id);
      return id;
    }

    /** Uruchamia kod użytkownika: łapie wyjątki (crash) i odświeża układ. */
    guard(fn) {
      if (!this.running) return undefined;
      try {
        this.interp.steps = 0;
        const r = fn();
        this.scheduleRelayout();
        return r;
      } catch (e) {
        this.crash(e);
        return undefined;
      }
    }

    scheduleRelayout() {
      if (this.relayoutPending) return;
      this.relayoutPending = true;
      requestAnimationFrame(() => {
        this.relayoutPending = false;
        const act = this.top();
        if (act && act.R) CC.renderer.relayout(act.R);
        (act && act.extraR || []).forEach(R => CC.renderer.relayout(R));
      });
    }

    crash(e) {
      if (!this.running) return;
      if (!(e instanceof KException) && !e.kotlin) console.error(e);
      const type = e.type || (e.kotlin ? 'CompileError' : 'RuntimeException');
      const javaType = /Exception$|Error$/.test(type) ? (/^(NullPointer|IllegalState|IllegalArgument|Arithmetic|IndexOutOfBounds|NumberFormat|UnsupportedOperation|ClassCast)/.test(type) ? 'java.lang.' + type : 'kotlin.' + type) : type;
      const act = this.top();
      const file = act ? (act.cls.file || '').split('/').pop() : 'MainActivity.kt';
      this.log('E', 'AndroidRuntime', 'FATAL EXCEPTION: main');
      this.log('E', 'AndroidRuntime', `Process: ${this.pkg}, PID: ${this.emu.pid}`);
      this.log('E', 'AndroidRuntime', `${javaType}: ${e.message}`);
      this.log('E', 'AndroidRuntime', `\tat ${this.pkg}.${act ? act.name : 'MainActivity'}(${file}:${e.kline || e.line || '?'})`);
      const appName = this.appName();
      this.stop(true);
      this.emu.showCrash(appName, { file: act && act.cls.file, line: e.kline || e.line });
    }

    appName() {
      const v = CC.project.values();
      return v.string.app_name || CC.project.data.name;
    }

    top() { return this.stack[this.stack.length - 1]; }

    /* ---------- Aktywności ---------- */
    launchActivity(name, intent) {
      const cls = this.interp.classes.get(name);
      if (!cls) {
        this.crash(new KException('ActivityNotFoundException', `Unable to find explicit activity class {${this.pkg}/${this.pkg}.${name}}; have you declared this activity in your AndroidManifest.xml?`));
        return;
      }
      const declared = CC.project.activities().some(a => a.name === name);
      if (!declared) {
        this.crash(new KException('ActivityNotFoundException', `Unable to find explicit activity class {${this.pkg}/${this.pkg}.${name}}; have you declared this activity in your AndroidManifest.xml?`));
        return;
      }
      const prev = this.top();
      if (prev) this.lifecycle(prev, ['onPause', 'onStop']);
      const act = {
        name, cls, intent: intent || this.newIntent(name), screen: this.emu.newScreen(), R: null, title: null,
        backCallbacks: [], extraR: [], rt: this
      };
      act.Rres = CC.renderer.createContext(this.emu.renderOpts());
      act.title = this.activityLabel(name);
      act.host = new ActivityHost(this, act);
      this.stack.push(act);
      this.emu.showScreen(act);
      this.log('I', 'ActivityTaskManager', `Displayed ${this.pkg}/.${name}`);
      this.guard(() => {
        act.obj = this.interp.instantiate(cls, [], act.host);
        act.obj.activity = act;
      });
      if (!this.running) return;
      this.lifecycle(act, [['onCreate', [null]], 'onStart', 'onResume']);
    }

    activityLabel(name) {
      const txt = CC.project.get(CC.project.manifestPath()) || '';
      const re = new RegExp(`<activity[^>]*android:name="\\.${name}"[^>]*android:label="([^"]+)"|<activity[^>]*android:label="([^"]+)"[^>]*android:name="\\.${name}"`);
      const m = re.exec(txt);
      if (m) return CC.renderer.resolveText(this.top() ? this.top().Rres : CC.renderer.createContext({}), m[1] || m[2]);
      return this.appName();
    }

    lifecycle(act, names) {
      for (const n of names) {
        const [name, args] = Array.isArray(n) ? n : [n, []];
        if (!this.running || !act.obj) return;
        if (this.interp.findFun(act.cls, name, args.length)) this.guard(() => {
          this.interp.callMethod(act.obj, name, args);
          if (name === 'onCreate' && !act.obj.superOnCreateCalled) throw new KException('SuperNotCalledException', `Activity {${this.pkg}/${this.pkg}.${act.name}} did not call through to super.onCreate()`, (this.interp.findFun(act.cls, 'onCreate', 1) || {}).line);
        });
      }
    }

    finishActivity(act) {
      const i = this.stack.indexOf(act);
      if (i < 0) return;
      this.lifecycle(act, ['onPause', 'onStop', 'onDestroy']);
      this.stack.splice(i, 1);
      act.screen.remove();
      const top = this.top();
      if (top) { this.emu.showScreen(top); this.lifecycle(top, ['onRestart', 'onStart', 'onResume']); this.scheduleRelayout(); }
      else { this.log('I', 'ActivityManager', `Process ${this.pkg} finished`); this.running = false; this.emu.showHome(); }
    }

    back() {
      if (this.emu.closeTopOverlay()) return;
      const act = this.top();
      if (!act) return;
      const cb = act.backCallbacks.filter(c => c.enabled !== false).pop();
      if (cb) { this.guard(() => (isFn(cb.fn) ? this.interp.callFn(cb.fn, []) : this.interp.callMethod(cb.fn, 'handleOnBackPressed', []))); return; }
      if (this.interp.findFun(act.cls, 'onBackPressed', 0)) { this.guard(() => this.interp.callMethod(act.obj, 'onBackPressed', [])); return; }
      this.finishActivity(act);
    }

    newIntent(target) { return new IntentObj(this, target || null); }

    /* ---------- Zasoby ---------- */
    res(ref) {
      const act = this.top();
      return (act && act.Rres) || CC.renderer.createContext(this.emu.renderOpts());
    }

    getString(ref, fmtArgs) {
      if (!(ref instanceof RRef)) return kStr(ref);
      const R = this.res();
      if (ref.android) return CC.renderer.resolveText(R, `@android:string/${ref.name}`);
      const s = R.values.string[ref.name];
      if (s == null) throw new KException('Resources.NotFoundException', `String resource ID R.string.${ref.name} not found`);
      return fmtArgs && fmtArgs.length ? kFormat(s, fmtArgs) : s;
    }

    color(v) {
      if (v instanceof RRef) return CC.renderer.resolveColor(this.res(), `@${v.android ? 'android:' : ''}color/${v.name}`) || '#000';
      if (typeof v === 'number') {
        const n = v >>> 0;
        const a = ((n >>> 24) & 255) / 255, r = (n >>> 16) & 255, g = (n >>> 8) & 255, b = n & 255;
        return `rgba(${r},${g},${b},${a.toFixed(3)})`;
      }
      return kStr(v);
    }

    renderLayout(name) {
      const text = CC.project.get(CC.project.layoutPath(name));
      if (text == null) throw new KException('Resources.NotFoundException', `Layout resource R.layout.${name} not found`);
      const parsed = CC.layoutXml.parse(text);
      if (!parsed.root) throw new KException('InflateException', `Binary XML file line #?: ${parsed.error}`);
      const holder = document.createElement('div');
      holder.className = 'rt-holder';
      const R = CC.renderer.render(parsed.root, holder, this.emu.renderOpts());
      return { el: R.rootEl, R, holder, layout: name };
    }

    /** Wstawia wyrenderowany layout jako zawartość aktywności. */
    setContent(act, rendered) {
      const host = act.screen.querySelector('.emu-content');
      host.innerHTML = '';
      for (const [k, v] of Object.entries(rendered.R.colors)) host.style.setProperty('--md-' + k, v);
      host.classList.toggle('night', rendered.R.night);
      host.appendChild(rendered.el);
      act.R = rendered.R;
      act.contentEl = rendered.el;
      act.layout = rendered.layout;
      CC.renderer.relayout(rendered.R);
      this.emu.contentChanged(act);
    }

    proxyFor(el, act) {
      if (!el) return null;
      if (!el.ccProxy) el.ccProxy = new ViewProxy(this, el, act || this.top());
      return el.ccProxy;
    }

    findIn(scopeEl, ref) {
      if (!scopeEl) return null;
      const id = ref instanceof RRef ? ref.name : kStr(ref);
      if (scopeEl.dataset && scopeEl.dataset.id === id) return scopeEl;
      return scopeEl.querySelector(`[data-id="${CSS.escape(id)}"]`);
    }

    /** Tworzy widok w kodzie: TextView(this), Button(this)... */
    createView(tag, act) {
      const node = { uid: CC.util.uid(), tag, attrs: { 'android:layout_width': 'wrap_content', 'android:layout_height': 'wrap_content' }, children: [] };
      if (tag === 'LinearLayout') node.attrs['android:orientation'] = 'horizontal';
      if (/EditText|ProgressBar|SeekBar/.test(tag)) node.attrs['android:layout_width'] = 'match_parent';
      const R = Object.assign(CC.renderer.createContext(this.emu.renderOpts()), {});
      const el = CC.renderer.renderSubtree(R, node, { attrs: {}, tag: 'LinearLayout' }, 'linear-v');
      return this.proxyFor(el, act);
    }

    /* ---------- Funkcje / obiekty globalne dla interpretera ---------- */
    builtin(name, interp) {
      if (!this.globalsCache) this.globalsCache = this.makeGlobals();
      if (name in this.globalsCache) return this.globalsCache[name];
      if (/^[A-Z]\w*Binding$/.test(name)) return this.bindingClass(name);
      const x = K.stdlibExtra && K.stdlibExtra.global(name, interp, this);
      if (x !== undefined) return x;
      return NF;
    }

    /** by viewModels() – jedna instancja ViewModel na klasę (przetrwa obrót ekranu jak w Androidzie). */
    viewModel(cls, interp) {
      if (!this.viewModels) this.viewModels = new Map();
      if (!this.viewModels.has(cls.name)) this.viewModels.set(cls.name, interp.instantiate(cls, [], this.classHost ? (o => this.classHost(cls, [], o, interp)) : null));
      return this.viewModels.get(cls.name);
    }

    builtinMember(obj, name, interp, line) { return K.stdlib.member(obj, name, interp, line); }

    builtinMethod(obj, name, args, interp, line, implicit) { return K.stdlib.method(obj, name, args, interp, line, implicit); }

    builtinCall(name, args, interp, line, targs) {
      const g = K.stdlib.globalCall(name, args, interp, line);
      if (g !== NF) return g;
      const act = this.top();
      switch (name) {
        case 'Intent': {
          const it = new IntentObj(this, null);
          if (args[1] && args[1].classRef) it.target = args[1].classRef;
          else if (typeof args[0] === 'string') { it.action = args[0]; if (args[1]) it.data = args[1]; }
          return it;
        }
        case 'Handler': return this.handlerObj();
        case 'Thread': return { kCall: n => (n === 'start' ? (this.timeout(() => this.guard(() => interp.callFn(args[0], [])), 0), undefined) : NF) };
        case 'thread': this.timeout(() => this.guard(() => interp.callFn(args[args.length - 1], [])), 0); return undefined;
        case 'ArrayAdapter': return new ArrayAdapterObj(this, (args[2] instanceof Array ? args[2] : args[args.length - 1]) || []);
        case 'LinearLayoutManager': return { kType: 'LinearLayoutManager', span: 1, horizontal: args[1] === 0 };
        case 'GridLayoutManager': return { kType: 'GridLayoutManager', span: num(args[1]) || 2 };
        case 'StaggeredGridLayoutManager': return { kType: 'GridLayoutManager', span: num(args[0]) || 2 };
        case 'MaterialAlertDialogBuilder': return new DialogBuilder(this);
        case 'Bundle': return new Map();
        case 'IntentFilter': return { action: args[0] };
        case 'Random': return this.globalsCache.Random;
        case 'Date': return { time: Date.now(), kGet: n => (n === 'time' ? Date.now() : NF), kToString: () => new Date().toString() };
        case 'Runnable': case 'OnClickListener': return args[0];
        case 'enableEdgeToEdge': return undefined;
        case 'delay': throw new KException('IllegalStateException', 'Suspend function \'delay\' should be called only from a coroutine or another suspend function (use lifecycleScope.launch { ... })', line);
      }
      // Widoki tworzone w kodzie: TextView(this)
      const tags = ['TextView', 'Button', 'EditText', 'ImageView', 'CheckBox', 'RadioButton', 'Switch', 'LinearLayout', 'FrameLayout', 'ProgressBar', 'SeekBar', 'ImageButton', 'Space', 'View', 'MaterialButton', 'Chip', 'CardView', 'MaterialCardView', 'RatingBar', 'ToggleButton', 'Spinner', 'ScrollView'];
      if (tags.includes(name)) return this.createView(name === 'MaterialButton' ? 'Button' : name, act);
      if (/(Listener|Callback|Runnable|Watcher)$/.test(name) && isFn(args[args.length - 1])) return args[args.length - 1];
      return NF;
    }

    /** Host dla klas użytkownika dziedziczących z klas Androida (ViewHolder, Adapter). */
    classHost(cls, args, obj, interp) {
      const sup = (cls.superName || '') + ' ' + (cls.supers || []).join(' ');
      if (/ViewHolder/.test(sup)) {
        let iv = args[0];
        if (iv && iv.isBinding) iv = iv.kGet('root');
        return { kGet: n => (n === 'itemView' ? iv : (n === 'adapterPosition' || n === 'bindingAdapterPosition' || n === 'layoutPosition' || n === 'absoluteAdapterPosition') ? (obj.boundPos ?? -1) : NF), kSet: () => NF, kCall: () => NF };
      }
      if (/Adapter/.test(sup)) return new AdapterHost(this, obj);
      if (/(Activity)$/.test(cls.superName || '')) return null;
      return null;
    }

    objectHost(superName, args, obj, interp) {
      if (/CountDownTimer/.test(superName)) return new CountDownTimerHost(this, obj, num(args[0]), num(args[1]));
      if (/OnBackPressedCallback/.test(superName)) {
        const h = { enabled: args[0] !== false, kGet: n => (n === 'isEnabled' ? h.enabled : NF), kSet: (n, v) => (n === 'isEnabled' ? (h.enabled = v, true) : NF), kCall: n => (n === 'remove' ? (h.removed = true, undefined) : NF) };
        return h;
      }
      if (/Adapter/.test(superName)) return new AdapterHost(this, obj);
      return null;
    }

    /* ---------- Obiekty globalne ---------- */
    makeGlobals() {
      const rt = this;
      const R = {
        kGet: type => ({ kGet: name => new RRef(type, name), kType: 'R.' + type })
      };
      const androidPkg = () => (K.stdlibExtra ? K.stdlibExtra.pkg(rt, rt.interp, 'android') : null);
      const androidR = { kGet: n => (n === 'R' ? { kGet: type => ({ kGet: name => new RRef(type, name, true) }) } : androidPkg() ? androidPkg().kGet(n) : NF), kCall: (n, a) => (androidPkg() ? androidPkg().kCall(n, a) : NF) };
      const COLORS = { RED: '#F44336', GREEN: '#4CAF50', BLUE: '#2196F3', BLACK: '#000000', WHITE: '#FFFFFF', GRAY: '#888888', DKGRAY: '#444444', LTGRAY: '#CCCCCC', YELLOW: '#FFEB3B', CYAN: '#00BCD4', MAGENTA: '#E91E63', TRANSPARENT: 'transparent' };
      const toastObj = constants({ LENGTH_SHORT: 0, LENGTH_LONG: 1 }, {
        makeText: (ctx, text, dur) => {
          const t = text instanceof RRef ? rt.getString(text) : kStr(text);
          return { kType: 'Toast', kCall: n => (n === 'show' ? (rt.emu.toast(t, dur === 1), undefined) : (n === 'cancel' || n === 'setGravity') ? undefined : NF) };
        }
      });
      const logObj = constants({}, Object.fromEntries(['d', 'i', 'w', 'e', 'v', 'wtf'].map(l => [l, (tag, msg) => { rt.log(l === 'wtf' ? 'A' : l.toUpperCase(), kStr(tag), kStr(msg)); return 0; }])));
      const view = constants({ VISIBLE: 0, INVISIBLE: 4, GONE: 8, FOCUS_DOWN: 130, FOCUS_UP: 33, TEXT_ALIGNMENT_CENTER: 4 });
      const color = constants(COLORS, {
        parseColor: s => { s = kStr(s); if (!/^#([0-9a-f]{6}|[0-9a-f]{8})$/i.test(s) && !/^[a-z]+$/i.test(s)) throw new KException('IllegalArgumentException', 'Unknown color'); return rt.color(CC.renderer.resolveColor(rt.res(), s) || s); },
        rgb: (r, g, b) => `rgb(${num(r)},${num(g)},${num(b)})`,
        argb: (a, r, g, b) => `rgba(${num(r)},${num(g)},${num(b)},${(num(a) / 255).toFixed(3)})`
      });
      const intentStatics = constants({ ACTION_VIEW: 'android.intent.action.VIEW', ACTION_SEND: 'android.intent.action.SEND', ACTION_DIAL: 'android.intent.action.DIAL', ACTION_CALL: 'android.intent.action.CALL', ACTION_SENDTO: 'android.intent.action.SENDTO', EXTRA_TEXT: 'android.intent.extra.TEXT', EXTRA_SUBJECT: 'android.intent.extra.SUBJECT', ACTION_BATTERY_CHANGED: 'android.intent.action.BATTERY_CHANGED', FLAG_ACTIVITY_NEW_TASK: 0x10000000, FLAG_ACTIVITY_CLEAR_TOP: 0x4000000, FLAG_ACTIVITY_CLEAR_TASK: 0x8000 }, {
        createChooser: (intent) => intent
      });
      const uri = constants({}, { parse: s => ({ kType: 'Uri', str: kStr(s), kToString() { return this.str; }, kGet(n) { return n === 'scheme' ? this.str.split(':')[0] : NF; } }) });
      const snackbar = constants({ LENGTH_SHORT: -1, LENGTH_LONG: 0, LENGTH_INDEFINITE: -2 }, {
        make: (v, text, dur) => {
          const spec = { text: text instanceof RRef ? rt.getString(text) : kStr(text), duration: num(dur) };
          const sb = {
            kType: 'Snackbar',
            kCall(n, args) {
              if (n === 'setAction') { spec.action = args[0] instanceof RRef ? rt.getString(args[0]) : kStr(args[0]); spec.onAction = args[1]; return sb; }
              if (n === 'show') { rt.emu.snackbar(spec, () => isFn(spec.onAction) && rt.guard(() => rt.interp.callFn(spec.onAction, [null]))); return undefined; }
              if (n === 'setDuration') { spec.duration = num(args[0]); return sb; }
              if (n === 'setActionTextColor' || n === 'setAnchorView' || n === 'setBackgroundTint' || n === 'setTextColor') return sb;
              if (n === 'dismiss') { rt.emu.closeSnackbar(); return undefined; }
              return NF;
            }
          };
          return sb;
        }
      });
      const alertDialog = { kGet: () => NF, kCall: (n) => (n === 'Builder' ? new DialogBuilder(rt) : NF) };
      const handlerStatics = constants({});
      const looper = constants({}, { getMainLooper: () => ({ kType: 'Looper' }), myLooper: () => ({ kType: 'Looper' }) });
      const random = constants({}, {
        nextInt: (a, b) => (b === undefined ? (a === undefined ? Math.floor(Math.random() * 2 ** 31) : Math.floor(Math.random() * num(a))) : num(a) + Math.floor(Math.random() * (num(b) - num(a)))),
        nextBoolean: () => Math.random() < 0.5,
        nextDouble: () => new KFloat(Math.random()),
        nextFloat: () => new KFloat(Math.random()),
        nextLong: () => Math.floor(Math.random() * 2 ** 31)
      });
      const math = constants({ PI: new KFloat(Math.PI), E: new KFloat(Math.E) }, {
        max: (a, b) => (num(a) > num(b) ? a : b), min: (a, b) => (num(a) < num(b) ? a : b), abs: a => (a instanceof KFloat ? new KFloat(Math.abs(a.v)) : Math.abs(a)),
        sqrt: a => new KFloat(Math.sqrt(num(a))), pow: (a, b) => new KFloat(Math.pow(num(a), num(b))), random: () => new KFloat(Math.random()),
        round: a => Math.round(num(a)), floor: a => new KFloat(Math.floor(num(a))), ceil: a => new KFloat(Math.ceil(num(a))),
        sin: a => new KFloat(Math.sin(num(a))), cos: a => new KFloat(Math.cos(num(a))), toRadians: a => new KFloat(num(a) * Math.PI / 180)
      });
      const system = constants({}, { currentTimeMillis: () => Date.now(), nanoTime: () => Math.round(performance.now() * 1e6), getProperty: () => null });
      const contextCompat = constants({}, { getColor: (ctx, id) => rt.color(id), checkSelfPermission: () => 0, getDrawable: (ctx, id) => id, startForegroundService: () => undefined });
      const activityCompat = constants({}, {
        requestPermissions: (act, perms, code) => {
          const list = Array.isArray(perms) ? perms.map(kStr) : [kStr(perms)];
          rt.emu.permissionDialog(list, granted => {
            const a = rt.top();
            if (a && rt.interp.findFun(a.cls, 'onRequestPermissionsResult', 3)) rt.guard(() => rt.interp.callMethod(a.obj, 'onRequestPermissionsResult', [code, list, list.map(() => (granted ? 0 : -1))]));
          });
          return undefined;
        }
      });
      const vibrationEffect = constants({ DEFAULT_AMPLITUDE: -1, EFFECT_CLICK: 0, EFFECT_HEAVY_CLICK: 5 }, { createOneShot: ms => num(ms), createWaveform: arr => (Array.isArray(arr) ? arr.reduce((s, x) => s + num(x), 0) : 300), createPredefined: () => 30 });
      const sensor = constants({ TYPE_ACCELEROMETER: 1, TYPE_MAGNETIC_FIELD: 2, TYPE_GYROSCOPE: 4, TYPE_LIGHT: 5, TYPE_PRESSURE: 6, TYPE_PROXIMITY: 8, TYPE_GRAVITY: 9, TYPE_LINEAR_ACCELERATION: 10, TYPE_ROTATION_VECTOR: 11, TYPE_AMBIENT_TEMPERATURE: 13, TYPE_STEP_COUNTER: 19 });
      const sensorManager = constants({ SENSOR_DELAY_NORMAL: 3, SENSOR_DELAY_UI: 2, SENSOR_DELAY_GAME: 1, SENSOR_DELAY_FASTEST: 0, GRAVITY_EARTH: new KFloat(9.80665) });
      const context = constants({ VIBRATOR_SERVICE: 'vibrator', VIBRATOR_MANAGER_SERVICE: 'vibrator_manager', SENSOR_SERVICE: 'sensor', LOCATION_SERVICE: 'location', BATTERY_SERVICE: 'batterymanager', CLIPBOARD_SERVICE: 'clipboard', INPUT_METHOD_SERVICE: 'input_method', AUDIO_SERVICE: 'audio', CONNECTIVITY_SERVICE: 'connectivity', MODE_PRIVATE: 0 });
      const build = { kGet: n => (n === 'VERSION' ? constants({ SDK_INT: 35, RELEASE: '15' }) : n === 'VERSION_CODES' ? constants({ O: 26, P: 28, Q: 29, R: 30, S: 31, TIRAMISU: 33, UPSIDE_DOWN_CAKE: 34, VANILLA_ICE_CREAM: 35 }) : ({ MODEL: rt.emu.deviceName(), MANUFACTURER: 'Google', BRAND: 'google', DEVICE: 'emu64', PRODUCT: 'sdk_gphone64' })[n] ?? NF) };
      const locationManager = constants({ GPS_PROVIDER: 'gps', NETWORK_PROVIDER: 'network', FUSED_PROVIDER: 'fused' });
      const packageManager = constants({ PERMISSION_GRANTED: 0, PERMISSION_DENIED: -1 });
      const manifest = { kGet: n => (n === 'permission' ? { kGet: p => 'android.permission.' + p } : NF) };
      const batteryManager = constants({ BATTERY_PROPERTY_CAPACITY: 4, EXTRA_LEVEL: 'level', EXTRA_SCALE: 'scale' });
      const layoutInflater = constants({}, { from: () => rt.inflater() });
      const gravity = constants({ CENTER: 17, TOP: 48, BOTTOM: 80, START: 8388611, END: 8388613, LEFT: 3, RIGHT: 5, CENTER_HORIZONTAL: 1, CENTER_VERTICAL: 16 });
      const typeface = constants({ BOLD: 1, ITALIC: 2, NORMAL: 0, BOLD_ITALIC: 3, DEFAULT: 'default', DEFAULT_BOLD: 'bold', MONOSPACE: 'monospace', SERIF: 'serif', SANS_SERIF: 'sans' }, { create: (f, s) => num(s) });
      const inputType = constants({ TYPE_CLASS_TEXT: 1, TYPE_CLASS_NUMBER: 2, TYPE_TEXT_VARIATION_PASSWORD: 128, TYPE_NUMBER_FLAG_DECIMAL: 8192 });
      const adapterView = constants({ INVALID_POSITION: -1 });
      const arrayAdapterStatics = constants({}, {
        createFromResource: (ctx, ref) => new ArrayAdapterObj(rt, (rt.res().values.array[ref.name] || []).slice())
      });
      const timeUnit = { kGet: u => ({ kCall: (n, a) => { const f = { MILLISECONDS: 1, SECONDS: 1000, MINUTES: 60000, HOURS: 3600000 }[u] || 1; if (n === 'toMillis') return num(a[0]) * f; if (n === 'toSeconds') return Math.floor(num(a[0]) * f / 1000); if (n === 'toMinutes') return Math.floor(num(a[0]) * f / 60000); return NF; } }) };
      const systemClock = constants({}, { elapsedRealtime: () => Math.round(performance.now()), uptimeMillis: () => Math.round(performance.now()) });
      const viewCompat = constants({}, { setOnApplyWindowInsetsListener: () => undefined, requireViewById: (v, id) => rt.proxyFor(rt.findIn(v.el(), id)) });
      const insetsType = { kGet: n => (n === 'Type' ? constants({}, { systemBars: () => 0, ime: () => 1, statusBars: () => 2, navigationBars: () => 3 }) : NF) };
      const clipData = constants({}, { newPlainText: (label, text) => ({ text: kStr(text) }) });
      const locale = constants({ ROOT: 'root', US: 'en-US', ENGLISH: 'en' }, { getDefault: () => ({ kToString: () => CC.i18n.lang === 'pl' ? 'pl_PL' : 'en_US', kGet: n => (n === 'language' ? CC.i18n.lang : NF) }) });
      const lifecycleScope = {
        kType: 'LifecycleCoroutineScope',
        kGet: n => K.async.coroutineScope(rt.interp, 'lifecycleScope', rt.top(), null).kGet(n),
        kCall: (n, args) => K.async.coroutineScope(rt.interp, 'lifecycleScope', rt.top(), null).kCall(n, args)
      };

      return {
        R, android: androidR, Toast: toastObj, Log: logObj, View: view, Color: color, Intent: intentStatics, Uri: uri,
        Snackbar: snackbar, AlertDialog: alertDialog, Handler: handlerStatics, Looper: looper, Random: random, Math: math,
        System: system, ContextCompat: contextCompat, ActivityCompat: activityCompat, VibrationEffect: vibrationEffect,
        Sensor: sensor, SensorManager: sensorManager, Context: context, Build: build, LocationManager: locationManager,
        PackageManager: packageManager, Manifest: manifest, BatteryManager: batteryManager, LayoutInflater: layoutInflater,
        Gravity: gravity, Typeface: typeface, InputType: inputType, AdapterView: adapterView, ArrayAdapter: arrayAdapterStatics,
        TimeUnit: timeUnit, SystemClock: systemClock, ViewCompat: viewCompat, WindowInsetsCompat: insetsType, ClipData: clipData,
        Locale: locale, lifecycleScope, RecyclerView: constants({ VERTICAL: 1, HORIZONTAL: 0 }), LinearLayoutManager: constants({ VERTICAL: 1, HORIZONTAL: 0 }),
        LinearLayout: constants({ VERTICAL: 1, HORIZONTAL: 0 }), Toolbar: dummy('Toolbar'), TypedValue: constants({ COMPLEX_UNIT_SP: 2, COMPLEX_UNIT_DIP: 1 }),
        HapticFeedbackConstants: constants({ VIRTUAL_KEY: 1, LONG_PRESS: 0, CONFIRM: 16 }), EditorInfo: constants({ IME_ACTION_DONE: 6, IME_ACTION_SEARCH: 3, IME_ACTION_SEND: 4, IME_ACTION_GO: 2 }),
        Gson: dummy('Gson'), Glide: dummy('Glide')
      };
    }

    handlerObj() {
      const rt = this;
      const pending = new Map();
      const run = fn => rt.guard(() => (isFn(fn) ? rt.interp.callFn(fn, []) : rt.interp.callMethod(fn, 'run', [])));
      return {
        kType: 'Handler',
        kCall(n, args) {
          switch (n) {
            case 'post': { const id = rt.timeout(() => run(args[0]), 0); pending.set(args[0], id); return true; }
            case 'postDelayed': { const fn = isFn(args[1]) && !isFn(args[0]) ? args[1] : args[0]; const ms = isFn(args[1]) && !isFn(args[0]) ? args[0] : args[1]; const id = rt.timeout(() => run(fn), ms); pending.set(fn, id); return true; }
            case 'removeCallbacks': { const id = pending.get(args[0]); if (id) { clearTimeout(id); rt.timers.delete(id); } return undefined; }
            case 'removeCallbacksAndMessages': pending.forEach(id => { clearTimeout(id); rt.timers.delete(id); }); pending.clear(); return undefined;
          }
          return NF;
        }
      };
    }

    inflater() {
      const rt = this;
      return {
        kType: 'LayoutInflater',
        kCall(n, args) {
          if (n !== 'inflate') return NF;
          const ref = args[0];
          const r = rt.renderLayout(ref.name);
          const act = rt.top();
          if (act) act.extraR.push(r.R);
          const parent = args[1];
          const attach = args.length >= 3 ? args[2] === true : !!parent;
          if (parent && attach && parent.el) { parent.slot().appendChild(r.el); CC.renderer.relayout(r.R); }
          return rt.proxyFor(r.el, act);
        }
      };
    }

    bindingClass(name) {
      const rt = this;
      const layout = snake(name.replace(/Binding$/, ''));
      return {
        kGet: () => NF,
        kCall(n, args) {
          if (n === 'inflate') {
            const r = rt.renderLayout(layout);
            const act = rt.top();
            if (act) act.extraR.push(r.R);
            const parent = args[1];
            if (parent && args[2] === true && parent.el) { parent.slot().appendChild(r.el); CC.renderer.relayout(r.R); }
            return new BindingObj(rt, r, act);
          }
          if (n === 'bind') {
            const v = args[0];
            return new BindingObj(rt, { el: v.el(), R: rt.top() && rt.top().R, layout }, rt.top());
          }
          return NF;
        }
      };
    }

    /* ---------- Czujniki / lokalizacja (z panelu emulatora lub telefonu) ---------- */
    dispatchSensor(type, values) {
      if (!this.running) return;
      for (const l of this.sensorListeners) {
        if (l.sensor.type !== type) continue;
        const event = {
          kType: 'SensorEvent',
          kGet: n => (n === 'values' ? values.map(v => new KFloat(v)) : n === 'sensor' ? l.sensor : n === 'timestamp' ? Math.round(performance.now() * 1e6) : n === 'accuracy' ? 3 : NF)
        };
        this.guard(() => (isFn(l.listener) ? this.interp.callFn(l.listener, [event]) : this.interp.callMethod(l.listener, 'onSensorChanged', [event])));
      }
    }

    dispatchLocation(loc) {
      if (!this.running) return;
      for (const l of this.locationListeners) {
        const obj = locationObj(loc);
        this.guard(() => (isFn(l) ? this.interp.callFn(l, [obj]) : this.interp.callMethod(l, 'onLocationChanged', [obj])));
      }
    }

    systemService(name) {
      const rt = this;
      switch (name) {
        case 'vibrator': case 'vibrator_manager': {
          const vib = { kType: 'Vibrator', kCall: (n, a) => (n === 'vibrate' ? (rt.emu.vibrate(num(a[0]) || 300), undefined) : n === 'hasVibrator' ? true : n === 'cancel' ? undefined : NF), kGet: n => (n === 'defaultVibrator' ? vib : NF) };
          return vib;
        }
        case 'sensor': return {
          kType: 'SensorManager',
          kCall(n, a) {
            if (n === 'getDefaultSensor') { const t = num(a[0]); return { type: t, kType: 'Sensor', kGet: p => (p === 'type' ? t : p === 'name' ? 'Emulator sensor ' + t : p === 'maximumRange' ? new KFloat(t === 8 ? 5 : 100) : NF) }; }
            if (n === 'registerListener') { if (a[1]) rt.sensorListeners.push({ listener: a[0], sensor: a[1] }); rt.emu.sensorsUsed(a[1] && a[1].type); return true; }
            if (n === 'unregisterListener') { rt.sensorListeners = rt.sensorListeners.filter(l => l.listener !== a[0]); return undefined; }
            if (n === 'getSensorList') return [];
            return NF;
          }
        };
        case 'location': return {
          kType: 'LocationManager',
          kCall(n, a) {
            if (n === 'getLastKnownLocation') return locationObj(rt.emu.location());
            if (n === 'requestLocationUpdates') { rt.locationListeners.push(a[a.length - 1]); rt.timeout(() => rt.dispatchLocation(rt.emu.location()), 300); return undefined; }
            if (n === 'removeUpdates') { rt.locationListeners = rt.locationListeners.filter(l => l !== a[0]); return undefined; }
            if (n === 'isProviderEnabled') return true;
            return NF;
          }
        };
        case 'batterymanager': return { kCall: (n, a) => (n === 'getIntProperty' ? rt.emu.battery().level : NF), kGet: n => (n === 'isCharging' ? rt.emu.battery().charging : NF) };
        case 'clipboard': return { kCall: (n, a) => { if (n === 'setPrimaryClip') { try { navigator.clipboard.writeText(a[0].text); } catch { /* */ } return undefined; } return NF; }, kSet: () => true, kGet: () => null };
        case 'input_method': return { kCall: n => (n === 'hideSoftInputFromWindow' ? (document.activeElement && document.activeElement.blur(), true) : n === 'showSoftInput' ? true : NF) };
        default: return dummy(name);
      }
    }

    prefs(name) {
      const key = `cc.prefs.${this.pkg}.${kStr(name)}`;
      const load = () => CC.util.store.get(key, {});
      const rt = this;
      const editor = () => {
        const data = load();
        const ed = {
          kType: 'SharedPreferences.Editor',
          kCall(n, a) {
            if (/^put/.test(n)) { data[kStr(a[0])] = a[1] instanceof KFloat ? { f: a[1].v } : a[1]; return ed; }
            if (n === 'remove') { delete data[kStr(a[0])]; return ed; }
            if (n === 'clear') { Object.keys(data).forEach(k => delete data[k]); return ed; }
            if (n === 'apply' || n === 'commit') { CC.util.store.set(key, data); return n === 'commit' ? true : undefined; }
            return NF;
          }
        };
        return ed;
      };
      return {
        kType: 'SharedPreferences',
        kCall(n, a, interp) {
          const d = load();
          const k = kStr(a[0]);
          const val = d[k];
          if (n === 'getString') return val != null ? String(val) : (a[1] ?? null);
          if (n === 'getInt' || n === 'getLong') return val != null ? val : a[1];
          if (n === 'getBoolean') return val != null ? !!val : a[1];
          if (n === 'getFloat') return val != null ? new KFloat(val.f ?? val) : a[1];
          if (n === 'contains') return k in d;
          if (n === 'getAll') return new Map(Object.entries(d));
          if (n === 'edit') {
            const ed = editor();
            if (isFn(a[0])) { rt.interp.callWithReceiver(a[0], ed, []); ed.kCall('apply', []); return undefined; }
            return ed;
          }
          return NF;
        }
      };
    }
  }

  function locationObj(loc) {
    return { kType: 'Location', kGet: n => ({ latitude: new KFloat(loc.lat), longitude: new KFloat(loc.lng), accuracy: new KFloat(5), altitude: new KFloat(loc.alt || 100), speed: new KFloat(0), time: Date.now() })[n] ?? NF, kToString: () => `Location[gps ${loc.lat},${loc.lng}]` };
  }

  /* ===================================================================== */
  /** API aktywności (this w MainActivity). */
  class ActivityHost {
    constructor(rt, act) { this.rt = rt; this.act = act; }

    kToString() { return `${this.rt.pkg}.${this.act.name}@${(Math.random() * 1e8 | 0).toString(16)}`; }

    kGet(n) {
      const rt = this.rt, act = this.act;
      switch (n) {
        case 'intent': return act.intent;
        case 'layoutInflater': return rt.inflater();
        case 'title': return act.title;
        case 'applicationContext': case 'baseContext': case 'context': return act.obj;
        case 'packageName': return rt.pkg;
        case 'localClassName': return act.name;
        case 'isFinishing': return false;
        case 'resources': return this.resources();
        case 'supportActionBar': case 'actionBar': return this.actionBar();
        case 'window': return dummy('Window');
        case 'onBackPressedDispatcher': return {
          kCall: (m, a) => { if (m === 'addCallback') { const cb = a[a.length - 1]; act.backCallbacks.push(isFn(cb) ? { fn: cb } : { fn: cb, get enabled() { return !(cb.host && (cb.host.enabled === false || cb.host.removed)); } }); return undefined; } if (m === 'onBackPressed') { rt.back(); return undefined; } return NF; }
        };
        case 'lifecycleScope': return K.async.coroutineScope(rt.interp, 'lifecycleScope', act, null);
        case 'MODE_PRIVATE': return 0;
        case 'MODE_APPEND': return 32768;
        case 'contentResolver': case 'lifecycle': case 'savedStateRegistry': return dummy(n);
      }
      return NF;
    }

    kSet(n, v) {
      if (n === 'title') { this.act.title = kStr(v); this.rt.emu.setTitle(this.act, this.act.title); return true; }
      if (n === 'requestedOrientation') return true;
      return NF;
    }

    resources() {
      const rt = this.rt;
      return {
        kType: 'Resources',
        kGet: n => (n === 'displayMetrics' ? { kGet: m => ({ density: new KFloat(2.625), widthPixels: Math.round(rt.emu.size().w * 2.625), heightPixels: Math.round(rt.emu.size().h * 2.625), densityDpi: 420 })[m] ?? NF } : n === 'configuration' ? { kGet: m => (m === 'orientation' ? (rt.emu.isLandscape() ? 2 : 1) : m === 'uiMode' ? (rt.emu.renderOpts().night ? 0x20 : 0x10) : NF) } : NF),
        kCall: (n, a) => {
          if (n === 'getString') return rt.getString(a[0], a.slice(1));
          if (n === 'getStringArray') return (rt.res().values.array[a[0].name] || []).slice();
          if (n === 'getColor') return rt.color(a[0]);
          if (n === 'getInteger') return parseInt(rt.res().values.integer[a[0].name] || '0', 10);
          if (n === 'getBoolean') return rt.res().values.bool[a[0].name] === 'true';
          if (n === 'getDimension' || n === 'getDimensionPixelSize') return new KFloat((CC.renderer.dp(rt.res(), `@dimen/${a[0].name}`) || 0) * 2.625);
          return NF;
        }
      };
    }

    actionBar() {
      const rt = this.rt, act = this.act;
      return {
        kType: 'ActionBar',
        kGet: n => (n === 'title' ? act.title : n === 'isShowing' ? !act.hideActionBar : NF),
        kSet: (n, v) => { if (n === 'title') { act.title = kStr(v); rt.emu.setTitle(act, act.title); return true; } if (n === 'subtitle') { act.subtitle = kStr(v); rt.emu.setTitle(act, act.title); return true; } return true; },
        kCall: (n, a) => {
          if (n === 'hide') { act.hideActionBar = true; rt.emu.updateActionBar(act); return undefined; }
          if (n === 'show') { act.hideActionBar = false; rt.emu.updateActionBar(act); return undefined; }
          if (n === 'setDisplayHomeAsUpEnabled') { act.homeAsUp = !!a[0]; rt.emu.updateActionBar(act); return undefined; }
          if (n === 'setTitle') { act.title = a[0] instanceof RRef ? rt.getString(a[0]) : kStr(a[0]); rt.emu.setTitle(act, act.title); return undefined; }
          return undefined;
        }
      };
    }

    kCall(n, args, interp, targs, isSuper) {
      const rt = this.rt, act = this.act;
      switch (n) {
        case 'onCreate': case 'onStart': case 'onResume': case 'onPause': case 'onStop': case 'onDestroy': case 'onRestart':
        case 'onSaveInstanceState': case 'onRequestPermissionsResult': case 'onActivityResult': case 'onConfigurationChanged':
          return undefined;
        case 'onBackPressed': if (isSuper) { rt.finishActivity(act); } return undefined;
        case 'onCreateOptionsMenu': case 'onOptionsItemSelected': return false;
        case 'setContentView': {
          const v = args[0];
          if (v instanceof RRef) rt.setContent(act, rt.renderLayout(v.name));
          else if (v && v.el) { const el = v.el(); const r = v.rendered || { el, R: el.ccR || rt.renderLayout(act.layout || 'activity_main').R, layout: v.layout }; rt.setContent(act, { el, R: r.R, layout: r.layout }); }
          return undefined;
        }
        case 'findViewById': case 'requireViewById': {
          const el = rt.findIn(act.contentEl, args[0]);
          if (!el && n === 'requireViewById') throw new KException('IllegalArgumentException', 'ID does not reference a View inside this Activity');
          return rt.proxyFor(el, act);
        }
        case 'getString': case 'getText': return rt.getString(args[0], args.slice(1));
        case 'getColor': return rt.color(args[0]);
        case 'getStringArray': return (rt.res().values.array[args[0].name] || []).slice();
        case 'startActivity': case 'startActivityForResult': {
          const it = args[0];
          if (it && it.target) rt.launchActivity(it.target, it);
          else if (it && it.action) rt.emu.externalIntent(it);
          return undefined;
        }
        case 'finish': case 'finishAffinity': rt.timeout(() => rt.finishActivity(act), 0); return undefined;
        case 'recreate': rt.timeout(() => { rt.finishActivity(act); rt.launchActivity(act.name, act.intent); }, 0); return undefined;
        case 'runOnUiThread': return interp.callFn(args[0], []);
        case 'getSystemService': return rt.systemService(kStr(args[0]));
        case 'getSharedPreferences': return rt.prefs(args[0]);
        case 'getPreferences': return rt.prefs(act.name);
        case 'setTitle': act.title = args[0] instanceof RRef ? rt.getString(args[0]) : kStr(args[0]); rt.emu.setTitle(act, act.title); return undefined;
        case 'setSupportActionBar': act.customToolbar = true; rt.emu.updateActionBar(act); return undefined;
        case 'enableEdgeToEdge': case 'setResult': case 'overridePendingTransition': case 'invalidateOptionsMenu': return undefined;
        case 'registerReceiver': if (args[1] && args[1].action === 'android.intent.action.BATTERY_CHANGED') { const b = rt.emu.battery(); const i = rt.newIntent(null); i.extras.set('level', b.level); i.extras.set('scale', 100); return i; } return null;
        case 'checkSelfPermission': return 0;
        case 'requestPermissions': return rt.globalsCache.ActivityCompat.kCall('requestPermissions', [act.obj, args[0], args[1]]);
        case 'registerForActivityResult': return { kCall: (m, a) => (m === 'launch' ? (rt.guard(() => interp.callFn(args[1], [true])), undefined) : NF) };
        case 'getDrawable': return args[0];
        case 'getPackageManager': return dummy('PackageManager');
      }
      if (/^(get|is)([A-Z]\w*)$/.test(n) && !args.length) { const v = this.kGet(lcFirst(n.replace(/^(get)/, ''))); if (v !== NF) return v; }
      return NF;
    }
  }

  /* ===================================================================== */
  class IntentObj {
    constructor(rt, target) { this.rt = rt; this.target = target; this.extras = new Map(); this.action = null; this.data = null; this.kType = 'Intent'; }
    kGet(n) { if (n === 'action') return this.action; if (n === 'data') return this.data; if (n === 'extras') return this.extras.size ? { kCall: (m, a) => this.kCall(m.replace(/^get(\w+)$/, 'get$1Extra'), a) } : null; return NF; }
    kSet(n, v) { if (n === 'action') { this.action = v; return true; } if (n === 'data') { this.data = v; return true; } if (n === 'type' || n === 'flags') return true; return NF; }
    kCall(n, a) {
      const k = a[0] != null ? kStr(a[0]) : '';
      if (n === 'putExtra') { this.extras.set(k, a[1]); return this; }
      if (n === 'putExtras') return this;
      if (n === 'hasExtra') return this.extras.has(k);
      if (/^get\w*Extra$/.test(n)) {
        if (this.extras.has(k)) return this.extras.get(k);
        return a.length > 1 ? a[1] : null;
      }
      if (n === 'setAction') { this.action = a[0]; return this; }
      if (n === 'setData') { this.data = a[0]; return this; }
      if (n === 'setType' || n === 'addFlags' || n === 'setFlags' || n === 'addCategory' || n === 'setPackage') return this;
      if (n === 'setClass') { this.target = a[1] && a[1].classRef; return this; }
      return NF;
    }
  }

  class BindingObj {
    constructor(rt, rendered, act) { this.rt = rt; this.r = rendered; this.act = act; this.isBinding = true; this.kType = 'ViewBinding'; }
    kGet(n) {
      if (n === 'root') {
        const p = this.rt.proxyFor(this.r.el, this.act);
        p.rendered = this.r;
        p.layout = this.r.layout;
        return p;
      }
      // id w notacji snake_case lub camelCase
      const scope = this.r.el;
      const all = [...scope.querySelectorAll('[data-id]')];
      if (scope.dataset.id) all.unshift(scope);
      const el = all.find(e => camel(e.dataset.id) === n || e.dataset.id === n);
      if (el) {
        // <include> z id – zagnieżdżony binding
        if (el.classList.contains('v-included') && el.ccNode && el.ccNode.tag === 'include') return new BindingObj(this.rt, { el, R: this.r.R, layout: null }, this.act);
        return this.rt.proxyFor(el, this.act);
      }
      return NF;
    }
    kSet() { return NF; }
    kCall() { return NF; }
  }

  /* ===================================================================== */
  class ViewProxy {
    constructor(rt, el, act) {
      this.rt = rt; this._el = el; this.act = act;
      this.tf = { tx: 0, ty: 0, sx: 1, sy: 1, rot: 0 };
      this.kType = CC.layoutXml.shortTag(el.ccNode ? el.ccNode.tag : 'View');
    }
    el() { return this._el; }
    slot() { return this._el.ccSlot || this._el; }
    cc() { return this._el.cc || {}; }
    tag() { return this.kType; }
    kIs(t) { return t === 'View' || t === this.kType || (t === 'TextView' && /Button|EditText|CheckBox|Switch|Chip/.test(this.kType)) || (t === 'ViewGroup' && !!this._el.ccSlot) || (t === 'CompoundButton' && /CheckBox|Switch|Radio|Toggle|Chip/.test(this.kType)); }
    kEquals(o) { return o instanceof ViewProxy && o._el === this._el; }
    kToString() { return `${this.kType}{${this._el.dataset.id ? 'app:id/' + this._el.dataset.id : ''}}`; }

    call(listener, method, args) {
      const rt = this.rt;
      return rt.guard(() => (isFn(listener) ? rt.interp.callFn(listener, args) : rt.interp.callMethod(listener, method, args)));
    }

    listen(kind, evt, handler) {
      const el = this._el;
      el._ccl = el._ccl || {};
      if (el._ccl[kind]) el.removeEventListener(el._ccl[kind].evt, el._ccl[kind].h);
      if (!handler) { delete el._ccl[kind]; return; }
      el._ccl[kind] = { evt, h: handler };
      el.addEventListener(evt, handler);
    }

    applyTransform(animate, duration) {
      const t = this.tf;
      const el = this._el;
      if (animate) el.style.transition = `transform ${duration}ms ease, opacity ${duration}ms ease`;
      el.style.transform = `translate(${t.tx}px, ${t.ty}px) rotate(${t.rot}deg) scale(${t.sx}, ${t.sy})`;
    }

    visibility() { return this._el.classList.contains('gone') ? 8 : this._el.classList.contains('invisible') ? 4 : 0; }
    setVisibility(v) {
      v = num(v);
      this._el.classList.toggle('gone', v === 8);
      this._el.classList.toggle('invisible', v === 4);
      this.rt.scheduleRelayout();
    }

    kGet(n) {
      const el = this._el, cc = this.cc(), rt = this.rt;
      switch (n) {
        case 'text': return cc.getText ? cc.getText() : '';
        case 'hint': { const i = el.querySelector('input,textarea'); return i ? i.placeholder : ''; }
        case 'error': return el.dataset.error || null;
        case 'visibility': return this.visibility();
        case 'isVisible': return this.visibility() === 0;
        case 'isInvisible': return this.visibility() === 4;
        case 'isGone': return this.visibility() === 8;
        case 'isEnabled': return !el.classList.contains('disabled');
        case 'isClickable': case 'isFocusable': return true;
        case 'isChecked': return cc.isChecked ? cc.isChecked() : false;
        case 'progress': return cc.getProgress ? Math.round(cc.getProgress()) : 0;
        case 'value': return cc.getProgress ? new KFloat(cc.getProgress()) : 0;
        case 'max': case 'valueTo': return cc.getMax ? cc.getMax() : 100;
        case 'rating': return cc.getRating ? new KFloat(cc.getRating()) : new KFloat(0);
        case 'id': return el.dataset.id ? new RRef('id', el.dataset.id) : -1;
        case 'context': return this.act && this.act.obj;
        case 'tag': return el.ccTag ?? null;
        case 'alpha': return new KFloat(el.style.opacity === '' ? 1 : parseFloat(el.style.opacity));
        case 'rotation': return new KFloat(this.tf.rot);
        case 'scaleX': return new KFloat(this.tf.sx);
        case 'scaleY': return new KFloat(this.tf.sy);
        case 'translationX': return new KFloat(this.tf.tx);
        case 'translationY': return new KFloat(this.tf.ty);
        case 'width': case 'measuredWidth': return Math.round(el.offsetWidth * 2.625);
        case 'height': case 'measuredHeight': return Math.round(el.offsetHeight * 2.625);
        case 'selectedItem': return cc.getSelected ? cc.getSelected() : null;
        case 'selectedItemPosition': return cc.getPosition ? cc.getPosition() : -1;
        case 'checkedRadioButtonId': { const c = el.querySelector('.w-radio.checked'); return c && c.dataset.id ? new RRef('id', c.dataset.id) : -1; }
        case 'checkedChipId': { const c = el.querySelector('.w-chip.checked'); return c && c.dataset.id ? new RRef('id', c.dataset.id) : -1; }
        case 'checkedChipIds': return [...el.querySelectorAll('.w-chip.checked')].map(c => new RRef('id', c.dataset.id));
        case 'adapter': return el.ccAdapter ?? null;
        case 'layoutManager': return el.ccLayoutManager ?? null;
        case 'childCount': return [...this.slot().children].filter(c => c.classList.contains('v')).length;
        case 'title': { const t = el.querySelector('.tb-title'); return t ? t.textContent : ''; }
        case 'query': return cc.getText ? cc.getText() : '';
        case 'editText': { const i = el.querySelector('.v-TextInputEditText, .w-edit'); return i ? rt.proxyFor(i, this.act) : null; }
        case 'parent': { const p = el.parentElement && el.parentElement.closest('.v'); return p ? rt.proxyFor(p, this.act) : null; }
        case 'rootView': return rt.proxyFor(this.act.contentEl, this.act);
        case 'settings': return dummy('WebSettings');
        case 'date': return cc.getDate ? cc.getDate().getTime() : Date.now();
        case 'hour': case 'currentHour': return cc.getHour ? cc.getHour() : 0;
        case 'minute': case 'currentMinute': return cc.getMinute ? cc.getMinute() : 0;
        case 'textSize': return new KFloat(parseFloat(getComputedStyle(el).fontSize) * 2.625);
        case 'selectedTabPosition': { const tabs = [...el.querySelectorAll('.w-tab')]; return tabs.findIndex(t => t.classList.contains('sel')); }
        case 'isIndeterminate': return el.classList.contains('spin');
        case 'layoutParams': return dummy('LayoutParams');
        case 'paint': case 'paintFlags': case 'background': case 'typeface': case 'movementMethod': case 'keyListener': return dummy(n);
        case 'scrollY': return Math.round(el.scrollTop * 2.625);
        case 'numStars': return el.querySelectorAll('.star').length;
      }
      return NF;
    }

    kSet(n, v) {
      const el = this._el, cc = this.cc(), rt = this.rt;
      switch (n) {
        case 'text': if (cc.setText) cc.setText(v instanceof RRef ? rt.getString(v) : kStr(v)); rt.scheduleRelayout(); return true;
        case 'hint': { const i = el.querySelector('input,textarea'); if (i) i.placeholder = kStr(v); const l = el.querySelector('.til-label'); if (l) l.textContent = kStr(v); return true; }
        case 'error': if (cc.setError) cc.setError(v == null ? null : kStr(v)); else { el.classList.toggle('error', v != null); const e = el.querySelector('.til-err'); if (e) e.textContent = v == null ? '' : kStr(v); } return true;
        case 'visibility': this.setVisibility(v); return true;
        case 'isVisible': this.setVisibility(v ? 0 : 8); return true;
        case 'isInvisible': this.setVisibility(v ? 4 : 0); return true;
        case 'isGone': this.setVisibility(v ? 8 : 0); return true;
        case 'isEnabled': el.classList.toggle('disabled', !v); el.querySelectorAll('input,textarea,select').forEach(i => { i.disabled = !v; }); return true;
        case 'isChecked': if (cc.setChecked) cc.setChecked(!!v, false); return true;
        case 'progress': case 'value': if (cc.setProgress) cc.setProgress(num(v)); return true;
        case 'rating': if (cc.setRating) cc.setRating(num(v)); return true;
        case 'max': case 'valueTo': if (cc.setMax) cc.setMax(num(v)); return true;
        case 'tag': el.ccTag = v; return true;
        case 'alpha': el.style.opacity = num(v); return true;
        case 'rotation': this.tf.rot = num(v); this.applyTransform(); return true;
        case 'scaleX': this.tf.sx = num(v); this.applyTransform(); return true;
        case 'scaleY': this.tf.sy = num(v); this.applyTransform(); return true;
        case 'translationX': this.tf.tx = num(v) / 2.625; this.applyTransform(); return true;
        case 'translationY': this.tf.ty = num(v) / 2.625; this.applyTransform(); return true;
        case 'adapter': this.setAdapter(v); return true;
        case 'layoutManager': el.ccLayoutManager = v; if (v && v.span > 1) el.style.setProperty('--span', v.span); el.classList.toggle('grid', !!(v && v.span > 1)); el.classList.toggle('horizontal', !!(v && v.horizontal)); return true;
        case 'title': { const t = el.querySelector('.tb-title'); if (t) t.textContent = kStr(v); return true; }
        case 'onItemSelectedListener': this.onItemSelected(v); return true;
        case 'textSize': el.style.fontSize = num(v) + 'px'; el.querySelectorAll('.w-label,input,textarea').forEach(x => { x.style.fontSize = num(v) + 'px'; }); return true;
        case 'isClickable': case 'isFocusable': case 'isFocusableInTouchMode': case 'movementMethod': case 'keyListener': case 'paintFlags': case 'typeface': case 'layoutParams': case 'webViewClient': case 'webChromeClient': case 'isSingleSelection': case 'inputType': case 'imeOptions': case 'gravity': case 'maxLines': case 'isIndeterminate': case 'elevation': case 'background': case 'minValue': case 'maxValue': case 'wrapSelectorWheel': case 'numStars': case 'stepSize': return true;
        case 'selectedItemId': { const b = [...el.querySelectorAll('.bn-item')].find(x => x.dataset.id === (v && v.name)); if (b) b.click(); return true; }
        case 'scrollY': el.scrollTop = num(v) / 2.625; return true;
      }
      return NF;
    }

    setAdapter(adapter) {
      const el = this._el;
      el.ccAdapter = adapter;
      if (adapter instanceof ArrayAdapterObj) { adapter.views.add(this); adapter.apply(this); return; }
      if (adapter instanceof KObject && adapter.host instanceof AdapterHost) { adapter.host.recyclers.add(this); adapter.host.render(this); }
    }

    onItemSelected(listener) {
      this.listen('select', 'cc-select', e => this.call(listener, 'onItemSelected', [this, null, e.detail.position, e.detail.position]));
      // Android wywołuje onItemSelected dla pozycji 0 po ustawieniu
      const pos = this.cc().getPosition ? this.cc().getPosition() : 0;
      this.rt.timeout(() => this.call(listener, 'onItemSelected', [this, null, pos, pos]), 0);
    }

    kCall(n, a, interp) {
      const el = this._el, cc = this.cc(), rt = this.rt;
      const L = a[a.length - 1];
      switch (n) {
        case 'setOnClickListener':
          if (L == null) { this.listen('click', 'click', null); return undefined; }
          this.listen('click', 'click', ev => {
            if (el.classList.contains('disabled')) return;
            if (ev.target.closest('input,textarea,select') && !/Button|Chip|Card|Image|Fab/.test(this.kType)) return;
            ev.stopPropagation();
            this.call(L, 'onClick', [this]);
          });
          el.classList.add('clickable');
          return undefined;
        case 'setOnLongClickListener': {
          let timer;
          const down = () => { timer = setTimeout(() => { el.dataset.longFired = '1'; this.call(L, 'onLongClick', [this]); }, 500); };
          const up = () => clearTimeout(timer);
          this.listen('longdown', 'pointerdown', down);
          this.listen('longup', 'pointerup', up);
          return undefined;
        }
        case 'setOnCheckedChangeListener':
          if (this.kType === 'RadioGroup') {
            this.listen('checked', 'cc-group', e => this.call(L, 'onCheckedChanged', [this, e.detail.id ? new RRef('id', e.detail.id) : -1]));
          } else this.listen('checked', 'cc-checked', e => this.call(L, 'onCheckedChanged', [this, e.detail.checked]));
          return undefined;
        case 'addOnCheckedChangeListener': this.listen('checked2', 'cc-checked', e => this.call(L, 'onCheckedChanged', [this, e.detail.checked])); return undefined;
        case 'setOnSeekBarChangeListener':
          this.listen('progress', 'cc-progress', e => this.call(L, 'onProgressChanged', [this, Math.round(e.detail.progress), e.detail.user]));
          this.listen('track', 'cc-track', e => this.call(L, e.detail.start ? 'onStartTrackingTouch' : 'onStopTrackingTouch', [this]));
          return undefined;
        case 'addOnChangeListener': this.listen('progress', 'cc-progress', e => this.call(L, 'onValueChange', [this, new KFloat(e.detail.progress), e.detail.user])); return undefined;
        case 'setOnRatingBarChangeListener': this.listen('rating', 'cc-rating', e => this.call(L, 'onRatingChanged', [this, new KFloat(e.detail.rating), e.detail.user])); return undefined;
        case 'setOnValueChangedListener': { let old = cc.getProgress ? cc.getProgress() : 0; this.listen('progress', 'cc-progress', e => { this.call(L, 'onValueChange', [this, old, e.detail.progress]); old = e.detail.progress; }); return undefined; }
        case 'addTextChangedListener':
          this.listen('text', 'cc-text', e => {
            const s = e.detail;
            if (isFn(L)) { this.call(L, '', [s]); return; }
            if (interp.findFun(L.cls, 'onTextChanged', 4)) this.call(L, 'onTextChanged', [s, 0, 0, s.length]);
            if (interp.findFun(L.cls, 'afterTextChanged', 1)) this.call(L, 'afterTextChanged', [s]);
          });
          return undefined;
        case 'doAfterTextChanged': this.listen('text', 'cc-text', e => this.call(L, '', [e.detail])); return undefined;
        case 'doOnTextChanged': this.listen('text2', 'cc-text', e => this.call(L, '', [e.detail, 0, 0, e.detail.length])); return undefined;
        case 'doBeforeTextChanged': return undefined;
        case 'setOnItemClickListener': this.listen('itemclick', 'click', ev => { const r = ev.target.closest('.w-list-row'); if (r) this.call(L, 'onItemClick', [this, rt.proxyFor(r, this.act), +r.dataset.pos, +r.dataset.pos]); }); return undefined;
        case 'setOnItemSelectedListener': case 'setOnNavigationItemSelectedListener':
          if (this.kType === 'Spinner') { this.onItemSelected(L); return undefined; }
          this.listen('nav', 'cc-nav', e => this.call(L, 'onNavigationItemSelected', [{ kType: 'MenuItem', kGet: p => (p === 'itemId' ? new RRef('id', e.detail.id) : p === 'title' ? e.detail.title : NF) }]));
          return undefined;
        case 'addOnTabSelectedListener': this.listen('tab', 'cc-tab', e => this.call(L, 'onTabSelected', [{ kType: 'Tab', kGet: p => (p === 'position' ? e.detail.position : p === 'text' ? e.detail.text : NF) }])); return undefined;
        case 'setOnDateChangeListener': this.listen('date', 'cc-date', e => this.call(L, 'onSelectedDayChange', [this, e.detail.year, e.detail.month, e.detail.day])); return undefined;
        case 'setOnTimeChangedListener': this.listen('time', 'cc-time', e => this.call(L, 'onTimeChanged', [this, e.detail.hour, e.detail.minute])); return undefined;
        case 'setOnQueryTextListener':
          this.listen('qtext', 'cc-text', e => this.call(L, 'onQueryTextChange', [e.detail]));
          this.listen('qsubmit', 'cc-submit', e => this.call(L, 'onQueryTextSubmit', [e.detail]));
          return undefined;
        case 'setNavigationOnClickListener': { const nav = el.querySelector('.tb-nav'); if (nav) nav.onclick = () => this.call(L, 'onClick', [this]); return undefined; }
        case 'setOnEditorActionListener': this.listen('editor', 'keydown', ev => { if (ev.key === 'Enter') this.call(L, 'onEditorAction', [this, 6, null]); }); return undefined;
        case 'setOnTouchListener': case 'setOnFocusChangeListener': case 'setOnScrollChangeListener': return undefined;
        case 'setText': if (cc.setText) cc.setText(a[0] instanceof RRef ? rt.getString(a[0]) : kStr(a[0])); rt.scheduleRelayout(); return undefined;
        case 'append': if (cc.setText) cc.setText(cc.getText() + kStr(a[0])); rt.scheduleRelayout(); return undefined;
        case 'setTextColor': { const c = rt.color(a[0]); el.style.color = c; el.querySelectorAll('.w-label,input,textarea,.w-edit-text').forEach(x => { x.style.color = c; }); return undefined; }
        case 'setHintTextColor': return undefined;
        case 'setBackgroundColor': el.style.background = rt.color(a[0]); return undefined;
        case 'setBackgroundResource': { const R = rt.res(); const c = CC.renderer.resolveColor(R, `@${a[0].type}/${a[0].name}`); const url = CC.views.drawableUrl(R, `@${a[0].type}/${a[0].name}`); if (c) el.style.background = c; else if (url) { el.style.backgroundImage = `url("${url}")`; el.style.backgroundSize = '100% 100%'; } return undefined; }
        case 'setBackgroundTintList': case 'setBackgroundTint': return undefined;
        case 'setImageResource': if (cc.setImage) cc.setImage(`@${a[0].android ? 'android:' : ''}${a[0].type}/${a[0].name}`); return undefined;
        case 'setImageDrawable': if (cc.setImage) cc.setImage(a[0] instanceof RRef ? `@${a[0].type}/${a[0].name}` : null); return undefined;
        case 'setColorFilter': case 'setImageTintList': el.style.color = rt.color(a[0]); el.querySelectorAll('svg path').forEach(p => p.setAttribute('fill', rt.color(a[0]))); return undefined;
        case 'loadUrl': if (cc.loadUrl) cc.loadUrl(kStr(a[0])); return undefined;
        case 'loadData': case 'loadDataWithBaseURL': if (cc.loadData) cc.loadData(kStr(n === 'loadData' ? a[0] : a[1])); return undefined;
        case 'goBack': case 'reload': case 'stopLoading': return undefined;
        case 'canGoBack': return false;
        case 'performClick': el.click(); return true;
        case 'callOnClick': el.click(); return true;
        case 'requestFocus': { const i = el.querySelector('input,textarea') || el; if (i.focus) i.focus(); return true; }
        case 'clearFocus': { const i = el.querySelector('input,textarea'); if (i) i.blur(); return undefined; }
        case 'setSelection': if (cc.setSelection && this.kType === 'Spinner') cc.setSelection(num(a[0])); else { const i = el.querySelector('input,textarea'); if (i) try { i.setSelectionRange(num(a[0]), num(a[a.length - 1])); } catch { /* */ } } return undefined;
        case 'selectAll': { const i = el.querySelector('input,textarea'); if (i) i.select(); return undefined; }
        case 'check': { const r = rt.findIn(el, a[0]); if (r && r.cc) { el.querySelectorAll('.w-radio.checked, .w-chip.checked').forEach(x => x !== r && x.cc.setChecked(false)); r.cc.setChecked(true); el.dispatchEvent(new CustomEvent('cc-group', { detail: { id: r.dataset.id } })); } return undefined; }
        case 'clearCheck': el.querySelectorAll('.checked').forEach(x => x.cc && x.cc.setChecked(false)); return undefined;
        case 'toggle': if (cc.setChecked) cc.setChecked(!cc.isChecked(), false); return undefined;
        case 'findViewById': case 'requireViewById': return rt.proxyFor(rt.findIn(el, a[0]), this.act);
        case 'post': rt.timeout(() => this.call(a[0], 'run', []), 0); return true;
        case 'postDelayed': rt.timeout(() => this.call(a[0], 'run', []), a[1]); return true;
        case 'animate': return this.animator();
        case 'setPadding': case 'setPaddingRelative': case 'setTypeface': case 'setLayoutParams': case 'setHasFixedSize': case 'addItemDecoration': case 'setMovementMethod': case 'setOnApplyWindowInsetsListener': case 'setIs24HourView': case 'setWrapSelectorWheel': case 'scrollToPosition': case 'smoothScrollToPosition': case 'setDisplayedValues': return undefined;
        case 'setMinValue': if (cc.setMin) cc.setMin(a[0]); return undefined;
        case 'setMaxValue': if (cc.setMax) cc.setMax(a[0]); return undefined;
        case 'setTextSize': return this.kSet('textSize', a[a.length - 1]), undefined;
        case 'getChildAt': { const ch = [...this.slot().children].filter(c => c.classList.contains('v'))[num(a[0])]; return ch ? rt.proxyFor(ch, this.act) : null; }
        case 'addView': { const v = a[0]; if (v && v.el) { const child = v.el(); const kind = CC.renderer.layoutKind(el.ccNode || { tag: 'LinearLayout', attrs: {} }); child.style.alignSelf = kind === 'linear-v' && /EditText|ProgressBar|SeekBar/.test(v.kType) ? 'stretch' : ''; this.slot().appendChild(child); rt.scheduleRelayout(); } return undefined; }
        case 'removeView': { const v = a[0]; if (v && v.el) v.el().remove(); rt.scheduleRelayout(); return undefined; }
        case 'removeAllViews': [...this.slot().children].filter(c => c.classList.contains('v')).forEach(c => c.remove()); rt.scheduleRelayout(); return undefined;
        case 'show': case 'extend': this.setVisibility(0); return undefined;
        case 'hide': case 'shrink': this.setVisibility(8); return undefined;
        case 'smoothScrollTo': case 'scrollTo': el.scrollTo({ top: num(a[1]) / 2.625, left: num(a[0]) / 2.625, behavior: n === 'smoothScrollTo' ? 'smooth' : 'auto' }); return undefined;
        case 'fullScroll': el.scrollTo({ top: num(a[0]) === 130 ? el.scrollHeight : 0, behavior: 'smooth' }); return true;
        case 'getItemAtPosition': { const ad = el.ccAdapter; return ad && ad.items ? ad.items[num(a[0])] : (cc.getSelected ? cc.getSelected() : null); }
        case 'setAdapter': this.setAdapter(a[0]); return undefined;
        case 'setCompoundDrawablesWithIntrinsicBounds': case 'setError': if (n === 'setError') return this.kSet('error', a[0]), undefined; return undefined;
        case 'performHapticFeedback': rt.emu.vibrate(15); return true;
        case 'selectTab': return undefined;
        case 'getTabAt': { const tabs = [...el.querySelectorAll('.w-tab')]; const t = tabs[num(a[0])]; return t ? { kType: 'Tab', kCall: m => (m === 'select' ? (t.click(), undefined) : NF), kGet: p => (p === 'text' ? t.textContent : NF), kSet: (p, v) => (p === 'text' ? (t.textContent = kStr(v), true) : NF) } : null; }
        case 'setNavigationIcon': case 'inflateMenu': case 'setOnMenuItemClickListener': return undefined;
        case 'evaluateJavascript': return undefined;
      }
      // getX()/setX(v)/isX() → właściwości
      let m = /^set([A-Z]\w*)$/.exec(n);
      if (m && a.length === 1) { const p = lcFirst(m[1]); if (this.kSet(p, a[0]) !== NF) return undefined; if (this.kSet('is' + m[1], a[0]) !== NF) return undefined; }
      m = /^get([A-Z]\w*)$/.exec(n);
      if (m && !a.length) { const v = this.kGet(lcFirst(m[1])); if (v !== NF) return v; }
      m = /^is([A-Z]\w*)$/.exec(n);
      if (m && !a.length) { const v = this.kGet(n); if (v !== NF) return v; }
      return NF;
    }

    animator() {
      const proxy = this;
      const t = proxy.tf;
      let duration = 300, delay = 0, endAction = null;
      const target = {};
      let started = false;
      const start = () => {
        if (started) return; started = true;
        proxy.rt.timeout(() => {
          Object.assign(t, target.tf || {});
          if (target.alpha != null) proxy._el.style.opacity = target.alpha;
          proxy.applyTransform(true, duration);
          if (endAction) proxy.rt.timeout(() => proxy.call(endAction, 'run', []), duration);
        }, delay);
      };
      const set = (k, v) => { target.tf = target.tf || {}; target.tf[k] = v; };
      const an = {
        kType: 'ViewPropertyAnimator',
        kCall(n, a) {
          const v = num(a[0]);
          switch (n) {
            case 'alpha': target.alpha = v; break;
            case 'rotation': set('rot', v); break;
            case 'rotationBy': set('rot', t.rot + v); break;
            case 'scaleX': set('sx', v); break;
            case 'scaleY': set('sy', v); break;
            case 'translationX': set('tx', v / 2.625); break;
            case 'translationY': set('ty', v / 2.625); break;
            case 'translationXBy': set('tx', t.tx + v / 2.625); break;
            case 'translationYBy': set('ty', t.ty + v / 2.625); break;
            case 'setDuration': duration = v; break;
            case 'setStartDelay': delay = v; break;
            case 'withEndAction': endAction = a[0]; break;
            case 'setInterpolator': case 'withStartAction': case 'withLayer': break;
            case 'start': start(); return undefined;
            case 'cancel': started = true; return undefined;
            default: return NF;
          }
          // Android uruchamia animację automatycznie w następnej klatce
          setTimeout(start, 0);
          return an;
        }
      };
      return an;
    }
  }

  /* ===================================================================== */
  class ArrayAdapterObj {
    constructor(rt, items) { this.rt = rt; this.items = items; this.views = new Set(); this.kType = 'ArrayAdapter'; }
    apply(view) {
      const cc = view.cc();
      if (cc.setItems) cc.setItems(this.items.map(kStr));
    }
    kGet(n) { if (n === 'count') return this.items.length; return NF; }
    kCall(n, a) {
      switch (n) {
        case 'add': this.items.push(a[0]); this.refresh(); return undefined;
        case 'addAll': this.items.push(...a[0]); this.refresh(); return undefined;
        case 'remove': { const i = this.items.findIndex(x => keq(x, a[0])); if (i >= 0) this.items.splice(i, 1); this.refresh(); return undefined; }
        case 'insert': this.items.splice(num(a[1]), 0, a[0]); this.refresh(); return undefined;
        case 'clear': this.items.length = 0; this.refresh(); return undefined;
        case 'notifyDataSetChanged': this.refresh(); return undefined;
        case 'getItem': return this.items[num(a[0])];
        case 'getCount': return this.items.length;
        case 'getPosition': return this.items.findIndex(x => keq(x, a[0]));
        case 'setDropDownViewResource': case 'setNotifyOnChange': return undefined;
      }
      return NF;
    }
    refresh() { this.views.forEach(v => this.apply(v)); this.rt.scheduleRelayout(); }
  }

  /** Host klasy adaptera RecyclerView użytkownika. */
  class AdapterHost {
    constructor(rt, obj) { this.rt = rt; this.obj = obj; this.recyclers = new Set(); }
    kGet(n) { return n === 'itemCount' ? this.count() : NF; }
    kSet() { return NF; }
    count() { return num(this.rt.interp.callMethod(this.obj, 'getItemCount', [])); }
    kCall(n) {
      if (/^notify/.test(n)) { this.rt.timeout(() => this.recyclers.forEach(r => this.render(r)), 0); return undefined; }
      if (n === 'getItemViewType') return 0;
      if (n === 'getItemId') return -1;
      if (n === 'submitList') return undefined;
      return NF;
    }
    render(rv) {
      const rt = this.rt, interp = rt.interp;
      rt.guard(() => {
        const el = rv.el();
        const list = el.querySelector('.w-list') || el;
        list.classList.add('w-list');
        list.innerHTML = '';
        const n = this.count();
        const hasType = interp.findFun(this.obj.cls, 'getItemViewType', 1);
        for (let i = 0; i < n; i++) {
          const type = hasType ? interp.callMethod(this.obj, 'getItemViewType', [i]) : 0;
          const holder = interp.callMethod(this.obj, 'onCreateViewHolder', [rv, type]);
          if (holder instanceof KObject) holder.boundPos = i;
          interp.callMethod(this.obj, 'onBindViewHolder', [holder, i]);
          let item = holder && interp.tryMember(holder, 'itemView');
          if (item && item.isBinding) item = item.kGet('root');
          if (item && item.el) { const ie = item.el(); ie.classList.add('rv-item'); list.appendChild(ie); }
        }
      });
      // układ elementów po wstawieniu
      requestAnimationFrame(() => { const act = rt.top(); (act && act.extraR || []).forEach(R => CC.renderer.relayout(R)); });
    }
  }

  class CountDownTimerHost {
    constructor(rt, obj, total, interval) { this.rt = rt; this.obj = obj; this.total = total; this.interval = Math.max(10, interval); this.ids = []; }
    kGet() { return NF; }
    kSet() { return NF; }
    kCall(n) {
      const rt = this.rt;
      if (n === 'start') {
        this.cancel();
        const startAt = Date.now();
        const tick = () => {
          const left = this.total - (Date.now() - startAt);
          if (left <= 0) { rt.guard(() => rt.interp.callMethod(this.obj, 'onFinish', [])); return; }
          rt.guard(() => rt.interp.callMethod(this.obj, 'onTick', [left]));
          this.ids.push(rt.timeout(tick, Math.min(this.interval, left)));
        };
        this.ids.push(rt.timeout(tick, 0));
        return this.obj;
      }
      if (n === 'cancel') { this.cancel(); return undefined; }
      return NF;
    }
    cancel() { this.ids.forEach(id => { clearTimeout(id); this.rt.timers.delete(id); }); this.ids = []; }
  }

  class DialogBuilder {
    constructor(rt) { this.rt = rt; this.spec = { buttons: [] }; this.kType = 'AlertDialog.Builder'; }
    txt(v) { return v instanceof RRef ? this.rt.getString(v) : kStr(v); }
    kGet() { return NF; }
    kCall(n, a) {
      const s = this.spec, rt = this.rt;
      switch (n) {
        case 'setTitle': s.title = this.txt(a[0]); return this;
        case 'setMessage': s.message = this.txt(a[0]); return this;
        case 'setPositiveButton': s.buttons.push({ kind: 'positive', text: this.txt(a[0]), fn: a[1], which: -1 }); return this;
        case 'setNegativeButton': s.buttons.push({ kind: 'negative', text: this.txt(a[0]), fn: a[1], which: -2 }); return this;
        case 'setNeutralButton': s.buttons.push({ kind: 'neutral', text: this.txt(a[0]), fn: a[1], which: -3 }); return this;
        case 'setItems': s.items = (Array.isArray(a[0]) ? a[0] : rt.res().values.array[a[0].name] || []).map(kStr); s.onItem = a[1]; return this;
        case 'setSingleChoiceItems': s.items = (Array.isArray(a[0]) ? a[0] : rt.res().values.array[a[0].name] || []).map(kStr); s.checked = num(a[1]); s.onItem = a[2]; s.single = true; return this;
        case 'setCancelable': s.cancelable = !!a[0]; return this;
        case 'setView': s.view = a[0] && a[0].el ? a[0].el() : null; return this;
        case 'setIcon': case 'setOnDismissListener': case 'setOnCancelListener': return this;
        case 'create': return this.dialog();
        case 'show': { const d = this.dialog(); d.kCall('show', []); return d; }
      }
      return NF;
    }
    dialog() {
      const rt = this.rt, s = this.spec;
      let handle = null;
      const dlg = {
        kType: 'AlertDialog',
        kCall: (n, a) => {
          if (n === 'show') {
            handle = rt.emu.dialog(s, (btn, which) => {
              const fn = btn ? btn.fn : s.onItem;
              if (fn) rt.guard(() => (isFn(fn) ? rt.interp.callFn(fn, [dlg, btn ? btn.which : which]) : rt.interp.callMethod(fn, 'onClick', [dlg, btn ? btn.which : which])));
            });
            return undefined;
          }
          if (n === 'dismiss' || n === 'cancel') { if (handle) handle.close(); return undefined; }
          if (n === 'setCanceledOnTouchOutside' || n === 'setOnDismissListener') return undefined;
          return NF;
        },
        kGet: () => NF
      };
      return dlg;
    }
  }

  CC.AndroidRuntime = AndroidRuntime;
})();
