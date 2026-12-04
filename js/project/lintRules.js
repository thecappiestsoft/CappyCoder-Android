/*
 * project/lintRules.js – dodatkowe reguły walidacji, które wyłapują kod działający w symulatorze,
 * ale odrzucany przez kompilator Kotlina / AAPT w Android Studio:
 *  • brakujące importy (z automatyczną poprawką), • przypisanie do val, • niezgodne typy literałów,
 *  • nieznane metody widoków, • brak super.onCreate(), • duplikaty zasobów, • błędne wartości atrybutów,
 *  • nieznane atrybuty i klasy widoków, • brak android:exported przy intent-filter.
 */
(function () {
  'use strict';
  const CC = window.CC;
  const t = (k, p) => CC.t(k, p);
  const lineOf = (text, i) => text.slice(0, i).split('\n').length;

  /* ---------- Klasy wymagające importu ---------- */
  const EXTRA_IMPORTS = {
    Bundle: 'android.os', Handler: 'android.os', Looper: 'android.os', CountDownTimer: 'android.os', SystemClock: 'android.os',
    Vibrator: 'android.os', VibrationEffect: 'android.os', Build: 'android.os', BatteryManager: 'android.os',
    Intent: 'android.content', Context: 'android.content', SharedPreferences: 'android.content', ClipboardManager: 'android.content', ClipData: 'android.content',
    PackageManager: 'android.content.pm', Uri: 'android.net', Color: 'android.graphics', Typeface: 'android.graphics',
    View: 'android.view', ViewGroup: 'android.view', LayoutInflater: 'android.view', Gravity: 'android.view', MenuItem: 'android.view', Menu: 'android.view', MotionEvent: 'android.view', KeyEvent: 'android.view',
    InputMethodManager: 'android.view.inputmethod', EditorInfo: 'android.view.inputmethod',
    TextWatcher: 'android.text', Editable: 'android.text', InputType: 'android.text', Log: 'android.util',
    Sensor: 'android.hardware', SensorEvent: 'android.hardware', SensorEventListener: 'android.hardware', SensorManager: 'android.hardware',
    LocationManager: 'android.location', Location: 'android.location', LocationListener: 'android.location',
    AppCompatActivity: 'androidx.appcompat.app', AlertDialog: 'androidx.appcompat.app',
    ContextCompat: 'androidx.core.content', ActivityCompat: 'androidx.core.app', ViewCompat: 'androidx.core.view', WindowInsetsCompat: 'androidx.core.view',
    OnBackPressedCallback: 'androidx.activity', ViewModel: 'androidx.lifecycle', MutableLiveData: 'androidx.lifecycle', LiveData: 'androidx.lifecycle', Observer: 'androidx.lifecycle',
    Dispatchers: 'kotlinx.coroutines', Job: 'kotlinx.coroutines', MutableStateFlow: 'kotlinx.coroutines.flow', StateFlow: 'kotlinx.coroutines.flow',
    JSONObject: 'org.json', JSONArray: 'org.json', Date: 'java.util', Locale: 'java.util', Calendar: 'java.util', TimeUnit: 'java.util.concurrent',
    Random: 'kotlin.random', MaterialAlertDialogBuilder: 'com.google.android.material.dialog', Snackbar: 'com.google.android.material.snackbar',
    RecyclerView: 'androidx.recyclerview.widget', LinearLayoutManager: 'androidx.recyclerview.widget', GridLayoutManager: 'androidx.recyclerview.widget',
    ConstraintLayout: 'androidx.constraintlayout.widget', CardView: 'androidx.cardview.widget'
  };
  /** Funkcje najwyższego poziomu wymagające importu. */
  const FUN_IMPORTS = {
    enableEdgeToEdge: 'androidx.activity', viewModels: 'androidx.activity', lifecycleScope: 'androidx.lifecycle', viewModelScope: 'androidx.lifecycle',
    launch: 'kotlinx.coroutines', delay: 'kotlinx.coroutines', withContext: 'kotlinx.coroutines', async: 'kotlinx.coroutines', collectLatest: 'kotlinx.coroutines.flow', repeatOnLifecycle: 'androidx.lifecycle',
    sqrt: 'kotlin.math', abs: 'kotlin.math', pow: 'kotlin.math', roundToInt: 'kotlin.math', floor: 'kotlin.math', ceil: 'kotlin.math', sin: 'kotlin.math', cos: 'kotlin.math',
    doAfterTextChanged: 'androidx.core.widget', doOnTextChanged: 'androidx.core.widget', isVisible: 'androidx.core.view', isGone: 'androidx.core.view', edit: 'androidx.core.content'
  };

  function knownPackage(name) {
    if (EXTRA_IMPORTS[name]) return EXTRA_IMPORTS[name];
    const api = CC.androidApi && CC.androidApi.API[name];
    if (api && api.pkg && !/^kotlin(\.collections)?$/.test(api.pkg)) return api.pkg;
    // klasy widoków z palety
    const pal = CC.widgets && CC.widgets.PALETTE.find(p => CC.layoutXml.shortTag(p.tag) === name);
    if (pal) return pal.tag.includes('.') ? pal.tag.slice(0, pal.tag.lastIndexOf('.')) : 'android.widget';
    return null;
  }

  /** Kod bez komentarzy i zawartości stringów (pozycje zachowane). */
  function codeOnly(src) {
    return src
      .replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' '))
      .replace(/\/\/[^\n]*/g, m => ' '.repeat(m.length))
      .replace(/"""[\s\S]*?"""/g, m => m.replace(/[^\n]/g, ' '))
      .replace(/"(?:[^"\\\n]|\\.)*"/g, m => '"' + ' '.repeat(Math.max(0, m.length - 2)) + '"')
      .replace(/'(?:[^'\\\n]|\\.)'/g, m => ' '.repeat(m.length));
  }

  /** Lista brakujących importów w pliku: [{name, fqn, index}] */
  function missingImports(src, projectClasses) {
    const code = codeOnly(src);
    const imports = new Set();
    const wild = [];
    let m;
    const ire = /^import\s+([\w.]+)(\.\*)?(?:\s+as\s+\w+)?\s*$/gm;
    while ((m = ire.exec(src))) { if (m[2]) wild.push(m[1]); else imports.add(m[1]); }
    const pkgM = /^package\s+([\w.]+)/m.exec(src);
    const pkg = pkgM ? pkgM[1] : '';
    const imported = (fqn, name) => imports.has(fqn) || wild.some(w => fqn === w + '.' + name) || [...imports].some(i => i.endsWith('.' + name));
    const body = code.replace(/^(package|import)\s[^\n]*/gm, l => ' '.repeat(l.length));
    const out = [];
    const seen = new Set();
    const cre = /(?<![\w.])([A-Z][A-Za-z0-9_]*)\b/g;
    while ((m = cre.exec(body))) {
      const name = m[1];
      if (seen.has(name) || name === 'R' || projectClasses.has(name)) continue;
      if (/^[A-Z0-9_]+$/.test(name) && name.length > 1) continue; // stałe
      const p = knownPackage(name);
      if (!p || p === pkg) continue;
      seen.add(name);
      if (!imported(p + '.' + name, name)) out.push({ name, fqn: p + '.' + name, index: m.index });
    }
    const fre = /(?<![\w.])(enableEdgeToEdge|viewModels|lifecycleScope|viewModelScope|launch|delay|withContext|sqrt|abs|floor|ceil|sin|cos)\s*[({<]|\.(roundToInt|pow|doAfterTextChanged|doOnTextChanged|isVisible|isGone)\b|\.(edit)\s*\{|\.(launch|async|collectLatest)\s*[({]|(?<![\w.])(async|repeatOnLifecycle)\s*[({]|(?<![\w.])(lifecycleScope|viewModelScope)(?=\s*\.)/g;
    while ((m = fre.exec(body))) {
      const name = m[1] || m[2] || m[3] || m[4] || m[5] || m[6];
      if (seen.has(name)) continue;
      // własna funkcja o tej nazwie?
      if (new RegExp(`fun\\s+(?:[\\w.]+\\.)?${name}\\b`).test(body)) continue;
      const p = FUN_IMPORTS[name];
      seen.add(name);
      if (!imported(p + '.' + name, name)) out.push({ name, fqn: p + '.' + name, index: m.index });
    }
    return out;
  }

  /** Dodaje importy do tekstu pliku (posortowane, w bloku importów). */
  function addImports(src, fqns) {
    if (!fqns.length) return src;
    const importRe = /^import[ \t]+[\w.*]+(?:[ \t]+as[ \t]+\w+)?[ \t]*$/gm;
    const existing = src.match(importRe) || [];
    const all = [...new Set([...existing.map(s => s.trim()), ...fqns.map(f => 'import ' + f)])].sort();
    if (existing.length) {
      const start = src.search(importRe);
      const last = existing[existing.length - 1];
      const end = src.lastIndexOf(last) + last.length;
      return src.slice(0, start) + all.join('\n') + src.slice(end);
    }
    const pk = /^package[ \t]+[\w.]+[ \t]*$/m.exec(src);
    if (pk) { const e = pk.index + pk[0].length; return src.slice(0, e) + '\n\n' + all.join('\n') + src.slice(e); }
    return all.join('\n') + '\n\n' + src;
  }

  function projectClassNames(files) {
    const set = new Set();
    for (const [p, src] of Object.entries(files)) {
      if (!p.endsWith('.kt')) continue;
      const re = /(?:class|object|interface)\s+(\w+)/g;
      let m;
      while ((m = re.exec(src))) set.add(m[1]);
      // klasy ViewBinding
    }
    Object.keys(files).forEach(p => {
      const m = /\/res\/layout\/(\w+)\.xml$/.exec(p);
      if (m) set.add(m[1].split('_').map(s => s.charAt(0).toUpperCase() + s.slice(1)).join('') + 'Binding');
    });
    return set;
  }

  /* ---------- Wartości atrybutów ---------- */
  const DIM_RE = /^(-?\d+(\.\d+)?(dp|sp|px|dip|pt|mm|in)|@dimen\/\w+|@android:dimen\/\w+|\?(android:)?(attr\/)?\w+)$/;
  const SIZE_RE = /^(match_parent|wrap_content|fill_parent)$/;
  const COLOR_RE = /^(#([0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})|@(android:)?color\/\w+|@(android:)?drawable\/\w+|@mipmap\/\w+|\?(android:)?(attr\/)?\w+|@null)$/;
  const DIM_ATTRS = /^android:(layout_margin\w*|padding\w*|textSize|elevation|minHeight|minWidth|maxWidth|maxHeight|drawablePadding|lineSpacingExtra|layout_width|layout_height)$|^app:(cardCornerRadius|cardElevation|cornerRadius|strokeWidth|layout_constraintGuide_begin|layout_constraintGuide_end)$/;
  const COLOR_ATTRS = /^android:(textColor|textColorHint|tint|backgroundTint|foregroundTint)$|^app:(cardBackgroundColor|strokeColor|titleTextColor|backgroundTint|tint|iconTint)$/;
  const ENUMS = {
    'android:visibility': ['visible', 'invisible', 'gone'], 'android:orientation': ['vertical', 'horizontal'],
    'android:scaleType': ['fitCenter', 'centerCrop', 'centerInside', 'center', 'fitXY', 'fitStart', 'fitEnd', 'matrix'],
    'android:textAlignment': ['inherit', 'gravity', 'textStart', 'textEnd', 'center', 'viewStart', 'viewEnd']
  };
  const BOOL_ATTRS = /^android:(checked|enabled|clickable|focusable|indeterminate|textAllCaps|isIndicator|singleLine|checkable|exported|layout_alignParent\w+|layout_center\w+)$/;
  const GRAVITY = ['top', 'bottom', 'left', 'right', 'center_vertical', 'fill_vertical', 'center_horizontal', 'fill_horizontal', 'center', 'fill', 'clip_vertical', 'clip_horizontal', 'start', 'end'];
  /** Dodatkowe poprawne atrybuty (poza listą podpowiedzi), aby nie zgłaszać fałszywych ostrzeżeń. */
  const MORE_ATTRS = new Set(('android:layout_weight android:gravity android:layout_gravity android:textColorHint android:textColorLink android:drawableTop android:drawableBottom android:drawableTint ' +
    'android:ellipsize android:lineSpacingMultiplier android:breakStrategy android:hyphenationFrequency android:includeFontPadding android:shadowColor android:shadowRadius ' +
    'android:shadowDx android:shadowDy android:foreground android:foregroundTint android:stateListAnimator android:translationX android:translationY android:translationZ ' +
    'android:scaleX android:scaleY android:fitsSystemWindows android:clipToPadding android:clipChildren android:nestedScrollingEnabled android:scrollbars ' +
    'android:fillViewport android:divider android:dividerHeight android:showDividers android:weightSum android:baselineAligned android:measureWithLargestChild ' +
    'android:stretchColumns android:shrinkColumns android:layout_column android:layout_span android:rowCount android:numColumns android:horizontalSpacing android:verticalSpacing ' +
    'android:stretchMode android:columnWidth android:choiceMode android:spinnerMode android:prompt android:popupBackground android:dropDownWidth ' +
    'android:thumb android:progressDrawable android:progressTint android:progressBackgroundTint android:thumbTint android:secondaryProgress android:indeterminateTint ' +
    'android:buttonTint android:button android:switchMinWidth android:thumbTextPadding android:showText android:splitTrack android:minEms android:maxEms ' +
    'android:digits android:text android:textIsSelectable android:selectAllOnFocus android:cursorVisible android:textCursorDrawable android:password ' +
    'android:adjustViewBounds android:cropToPadding android:maxLength android:numeric android:phoneNumber android:capitalize android:autoLink ' +
    'android:layout_alignWithParentIfMissing android:layout_alignBaseline android:layout_toRightOf android:layout_toLeftOf android:layout_alignLeft android:layout_alignRight ' +
    'android:layout_alignTop android:layout_alignBottom android:layout_alignStart android:layout_alignEnd android:layout_marginLeft android:layout_marginRight ' +
    'android:paddingLeft android:paddingRight android:importantForAutofill android:labelFor android:screenReaderFocusable android:accessibilityHeading ' +
    'android:keepScreenOn android:hapticFeedbackEnabled android:soundEffectsEnabled android:longClickable android:focusableInTouchMode android:descendantFocusability ' +
    'android:animateLayoutChanges android:layoutDirection android:textDirection android:theme android:outlineProvider android:checkedButton android:firstDayOfWeek ' +
    'android:datePickerMode android:timePickerMode android:calendarViewShown android:spinnersShown android:format12Hour android:format24Hour android:timeZone ' +
    'android:queryHint android:iconifiedByDefault android:entries android:max android:min android:progress android:rating android:numStars android:stepSize ' +
    'android:value android:valueFrom android:valueTo android:inputType android:imeOptions android:hint android:lines android:minLines android:maxLines android:ems ' +
    'android:textOn android:textOff android:fontFamily android:typeface android:textStyle android:textSize android:letterSpacing android:src android:contentDescription').split(' '));

  function checkAttr(name, value) {
    if (/^(tools|xmlns)/.test(name) || name === 'style' || name === 'layout' || name === 'class') return null;
    if (String(value).trim() === '') return t('lint.emptyAttr', { attr: name });
    if (/^@/.test(value) || /^\?/.test(value)) {
      if (DIM_ATTRS.test(name) && !DIM_RE.test(value)) return null;
      return null;
    }
    if ((name === 'android:layout_width' || name === 'android:layout_height')) {
      if (!SIZE_RE.test(value) && !DIM_RE.test(value)) return t('lint.badDim', { attr: name, value });
      return null;
    }
    if (DIM_ATTRS.test(name) && !DIM_RE.test(value)) return t('lint.badDim', { attr: name, value });
    if (COLOR_ATTRS.test(name) && !COLOR_RE.test(value)) return t('lint.badColor', { attr: name, value });
    if (name === 'android:background' && /^#/.test(value) && !COLOR_RE.test(value)) return t('lint.badColor', { attr: name, value });
    if (ENUMS[name] && !ENUMS[name].includes(value)) return t('lint.badEnum', { attr: name, value, list: ENUMS[name].join(', ') });
    if (name === 'android:textStyle' && !value.split('|').every(v => ['normal', 'bold', 'italic'].includes(v.trim()))) return t('lint.badEnum', { attr: name, value, list: 'normal, bold, italic' });
    if ((name === 'android:gravity' || name === 'android:layout_gravity') && !value.split('|').every(v => GRAVITY.includes(v.trim()))) return t('lint.badEnum', { attr: name, value, list: GRAVITY.join(', ') });
    if (BOOL_ATTRS.test(name) && !['true', 'false'].includes(value)) return t('lint.badEnum', { attr: name, value, list: 'true, false' });
    return null;
  }

  function knownAttr(name) {
    if (!/^android:/.test(name)) return true; // app: zależy od biblioteki
    return CC.widgets.ALL_ATTRS.includes(name) || MORE_ATTRS.has(name);
  }

  function knownViewClass(tag, projectClasses) {
    const short = CC.layoutXml.shortTag(tag);
    if (['include', 'merge', 'fragment', 'requestFocus', 'view', 'tag'].includes(tag)) return true;
    if (CC.views.defs[short]) return true;
    if (projectClasses.has(short)) return true;
    if (/^(androidx|com\.google\.android\.material)\./.test(tag)) return 'maybe';
    return false;
  }

  /* ---------- Kotlin: proste sprawdzanie typów i wywołań ---------- */
  const SCOPE_FNS = new Set(['let', 'apply', 'also', 'run', 'takeIf', 'takeUnless', 'toString', 'equals', 'hashCode', 'javaClass']);

  function kotlinChecks(path, src, add) {
    const code = codeOnly(src);
    let m;
    // niezgodny typ literału: val x: Int = "abc"
    const tre = /\b(val|var)\s+(\w+)\s*:\s*(Int|Long|Double|Float|Boolean|String|Char)\??\s*=\s*("|'|-?\d+(\.\d+)?[fFL]?\b|true\b|false\b)/g;
    while ((m = tre.exec(src))) {
      const type = m[3], lit = m[4];
      const litType = lit === '"' ? 'String' : lit === "'" ? 'Char' : /^(true|false)$/.test(lit) ? 'Boolean' : /[.]|[fF]$/.test(lit) ? (/[fF]$/.test(lit) ? 'Float' : 'Double') : (/L$/.test(lit) ? 'Long' : 'Int');
      const ok = type === litType || (type === 'Long' && litType === 'Int') || (type === 'Double' && litType === 'Double');
      if (!ok) add(path, lineOf(src, m.index), 'error', t('lint.typeMismatch', { expected: type, actual: litType }));
    }
    // przypisanie do val
    const vals = new Set(), vars = new Set();
    const dre = /\b(val|var)\s+(\w+)/g;
    while ((m = dre.exec(code))) (m[1] === 'val' ? vals : vars).add(m[2]);
    vals.forEach(name => {
      if (vars.has(name)) return;
      const are = new RegExp(`(^|[;{\\s])${name}\\s*(=(?!=)|\\+=|-=|\\*=|/=|\\+\\+|--)`, 'gm');
      let a;
      while ((a = are.exec(code))) {
        const before = code.slice(Math.max(0, a.index - 40), a.index + a[1].length);
        if (/\b(val|var)\s*$/.test(before) || /\(\s*$/.test(before) || /,\s*$/.test(before)) continue; // deklaracja / argument nazwany
        add(path, lineOf(src, a.index + a[1].length), 'error', t('lint.valReassign', { name }));
      }
    });
    // brak super.onCreate w onCreate
    const oc = /override\s+fun\s+onCreate\s*\(([^)]*)\)\s*\{/g;
    while ((m = oc.exec(code))) {
      let depth = 0, i = m.index + m[0].length - 1, end = i;
      for (; i < code.length; i++) { if (code[i] === '{') depth++; else if (code[i] === '}' && --depth === 0) { end = i; break; } }
      const body = code.slice(m.index, end);
      if (!/super\.onCreate\s*\(/.test(body)) add(path, lineOf(src, m.index), 'error', t('lint.noSuper'));
    }
    // wywołania nieistniejących metod na widokach o znanym typie
    const types = {};
    const fre = /\b(?:val|var)\s+(\w+)\s*(?::\s*(\w+))?\s*=\s*findViewById(?:<(\w+)>)?/g;
    while ((m = fre.exec(code))) types[m[1]] = m[3] || m[2];
    const lre = /\b(?:lateinit\s+var|val|var)\s+(\w+)\s*:\s*(\w+)\b/g;
    const ambiguous = new Set();
    while ((m = lre.exec(code))) { if (types[m[1]] && types[m[1]] !== m[2]) ambiguous.add(m[1]); if (!types[m[1]]) types[m[1]] = m[2]; }
    // parametry funkcji i lambd o tej samej nazwie też czynią typ niepewnym
    const pre = /[(,]\s*(\w+)\s*:\s*(\w+)/g;
    while ((m = pre.exec(code))) if (types[m[1]] && types[m[1]] !== m[2]) ambiguous.add(m[1]);
    ambiguous.forEach(n => delete types[n]);
    ['List', 'MutableList', 'Array', 'Map', 'MutableMap', 'Set', 'MutableSet', 'String', 'Int', 'Long', 'Double', 'Float', 'Boolean', 'Char', 'Any', 'ArrayList', 'HashMap', 'Sequence'].forEach(tn => Object.keys(types).forEach(k => { if (types[k] === tn) delete types[k]; }));
    const cre = /(?<![\w.])(\w+)\??\.(\w+)\s*(\(|\{|=(?!=))/g;
    while ((m = cre.exec(code))) {
      const [, v, member] = m;
      const type = types[v];
      if (!type || !CC.androidApi.has(type) || SCOPE_FNS.has(member)) continue;
      const names = new Set(CC.androidApi.membersOf(type, false).map(i => i.label));
      const prop = member.replace(/^(get|set|is)([A-Z])/, (x, p1, c) => c.toLowerCase());
      if (names.has(member) || names.has(prop) || names.has('is' + member.charAt(0).toUpperCase() + member.slice(1))) continue;
      if (CC.androidApi.has(type) && CC.androidApi.API[type].members && CC.androidApi.API[type].members.length < 2 && !CC.androidApi.API[type].ext) continue;
      add(path, lineOf(src, m.index), 'warning', t('lint.unknownMember', { member, type }));
    }
  }

  /* ---------- Zasoby i layouty ---------- */
  function valuesChecks(path, text, add) {
    const doc = new DOMParser().parseFromString(text, 'application/xml');
    if (doc.querySelector('parsererror')) return;
    const seen = new Map();
    doc.querySelectorAll('resources > *').forEach(el => {
      const name = el.getAttribute('name');
      if (!name) return;
      const key = (el.tagName === 'string-array' || el.tagName === 'array' ? 'array' : el.tagName) + '/' + name;
      if (seen.has(key)) add(path, lineOf(text, text.indexOf(`name="${name}"`, text.indexOf(`name="${name}"`) + 1)), 'error', t('lint.dupRes', { name: key }));
      seen.set(key, true);
      if (el.tagName === 'string') {
        const v = el.textContent;
        if (/^[@?]/.test(v)) add(path, lineOf(text, text.indexOf(`name="${name}"`)), 'error', t('lint.strAt', { name }));
        if (/(^|[^\\])'/.test(v.replace(/\\'/g, ''))) add(path, lineOf(text, text.indexOf(`name="${name}"`)), 'error', t('lint.strApos', { name }));
      }
      if (el.tagName === 'color' && !/^#([0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$|^@/.test(el.textContent.trim())) add(path, lineOf(text, text.indexOf(`name="${name}"`)), 'error', t('lint.badColor', { attr: name, value: el.textContent.trim() }));
    });
  }

  function layoutChecks(path, text, add, projectClasses) {
    const parsed = CC.layoutXml.parse(text);
    if (!parsed.root) return;
    let cursor = 0;
    CC.layoutXml.walk(parsed.root, n => {
      const pos = text.indexOf('<' + n.tag, cursor);
      if (pos >= 0) cursor = pos + 1;
      const line = pos >= 0 ? lineOf(text, pos) : 1;
      const known = knownViewClass(n.tag, projectClasses);
      if (!known) add(path, line, 'error', t('lint.unknownClass', { tag: n.tag }));
      for (const [k, v] of Object.entries(n.attrs)) {
        const msg = checkAttr(k, v);
        const aline = (() => { const i = text.indexOf(k + '=', pos); return i < 0 ? line : lineOf(text, i); })();
        if (msg) add(path, aline, 'error', msg);
        else if (!knownAttr(k)) add(path, aline, 'warning', t('lint.unknownAttr', { attr: k }));
      }
      if (n.tag === 'include' && !n.attrs.layout) add(path, line, 'error', t('lint.includeNoLayout'));
      if (n.tag === 'include' && n.attrs.layout === '@layout/' + CC.util.basename(path).replace('.xml', '')) add(path, line, 'error', t('lint.includeSelf'));
    });
  }

  function manifestChecks(path, text, add) {
    const re = /<activity\b([^>]*)>([\s\S]*?)<\/activity>/g;
    let m;
    while ((m = re.exec(text))) {
      if (/<intent-filter/.test(m[2]) && !/android:exported=/.test(m[1])) add(path, lineOf(text, m.index), 'error', t('lint.noExported'));
    }
  }

  CC.lintRules = {
    missingImports, addImports, projectClassNames,

    run(add) {
      const P = CC.project;
      const files = P.files;
      const classes = projectClassNames(files);
      let n = 0;
      for (const path of P.paths()) {
        const text = files[path];
        if (typeof text !== 'string' || text.startsWith('data:')) continue;
        n++;
        if (path.endsWith('.kt')) {
          missingImports(text, classes).forEach(mi => add(path, lineOf(text, mi.index), 'error', t('lint.missingImport', { name: mi.name, fqn: mi.fqn }), { fix: 'import', fqn: mi.fqn }));
          kotlinChecks(path, text, add);
        } else if (/\/res\/values[\w-]*\/.*\.xml$/.test(path)) valuesChecks(path, text, add);
        else if (/\/res\/layout[\w-]*\/.*\.xml$/.test(path)) layoutChecks(path, text, add, classes);
        else if (/AndroidManifest\.xml$/.test(path)) manifestChecks(path, text, add);
      }
      return { files: n, rules: 24 };
    }
  };

  /** Dodaje brakujące importy we wszystkich plikach .kt (używane przy eksporcie i w „Napraw importy”). */
  CC.lintFixImports = function (files) {
    const classes = projectClassNames(files);
    const out = Object.assign({}, files);
    for (const [p, src] of Object.entries(files)) {
      if (!p.endsWith('.kt') || typeof src !== 'string') continue;
      const miss = missingImports(src, classes);
      if (miss.length) out[p] = addImports(src, [...new Set(miss.map(x => x.fqn))]);
    }
    return out;
  };
})();
