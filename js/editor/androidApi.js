/*
 * editor/androidApi.js – baza podpowiedzi API Androida / Kotlina dla edytora kodu.
 * Format członka: "nazwa: Typ" (właściwość) lub "nazwa(param: Typ): Zwracany" (metoda).
 * Klasa: { pkg, ext (nadklasa), members:[], statics:[] }
 */
(function () {
  'use strict';
  const CC = window.CC;

  const VIEW = [
    'id: Int', 'visibility: Int', 'isEnabled: Boolean', 'isClickable: Boolean', 'alpha: Float', 'rotation: Float', 'tag: Any?',
    'translationX: Float', 'translationY: Float', 'scaleX: Float', 'scaleY: Float', 'elevation: Float', 'context: Context', 'width: Int', 'height: Int',
    'setOnClickListener(l: (View) -> Unit)', 'setOnLongClickListener(l: (View) -> Boolean)', 'setBackgroundColor(color: Int)',
    'setBackgroundResource(resid: Int)', 'setPadding(left: Int, top: Int, right: Int, bottom: Int)', 'requestFocus(): Boolean',
    'performClick(): Boolean', 'animate(): ViewPropertyAnimator', 'post(action: Runnable): Boolean', 'postDelayed(action: Runnable, delayMillis: Long): Boolean',
    'invalidate()', 'findViewById<T>(id: Int): T'
  ];
  const TEXTVIEW = [
    'text: CharSequence', 'hint: CharSequence', 'textSize: Float', 'error: CharSequence?', 'gravity: Int', 'maxLines: Int',
    'setText(text: CharSequence)', 'setTextColor(color: Int)', 'setTextSize(size: Float)', 'setHint(hint: CharSequence)',
    'append(text: CharSequence)', 'setTypeface(tf: Typeface?)', 'addTextChangedListener(watcher: TextWatcher)', 'doAfterTextChanged(action: (Editable?) -> Unit)',
    'doOnTextChanged(action: (CharSequence?, Int, Int, Int) -> Unit)'
  ];
  const COMPOUND = ['isChecked: Boolean', 'toggle()', 'setOnCheckedChangeListener(l: (CompoundButton, Boolean) -> Unit)'];
  const PROGRESS = ['progress: Int', 'max: Int', 'min: Int', 'isIndeterminate: Boolean', 'incrementProgressBy(diff: Int)'];

  const API = {
    View: { pkg: 'android.view', members: VIEW, statics: ['VISIBLE: Int', 'INVISIBLE: Int', 'GONE: Int', 'OnClickListener'] },
    ViewGroup: { pkg: 'android.view', ext: 'View', members: ['childCount: Int', 'addView(child: View)', 'removeView(view: View)', 'removeAllViews()', 'getChildAt(index: Int): View'] },
    TextView: { pkg: 'android.widget', ext: 'View', members: TEXTVIEW },
    EditText: { pkg: 'android.widget', ext: 'TextView', members: ['text: Editable', 'selectAll()', 'setSelection(index: Int)'] },
    AutoCompleteTextView: { pkg: 'android.widget', ext: 'EditText', members: ['setAdapter(adapter: ListAdapter)', 'threshold: Int'] },
    Button: { pkg: 'android.widget', ext: 'TextView', members: [] },
    ImageButton: { pkg: 'android.widget', ext: 'ImageView', members: [] },
    ImageView: { pkg: 'android.widget', ext: 'View', members: ['setImageResource(resId: Int)', 'setImageDrawable(drawable: Drawable?)', 'setColorFilter(color: Int)', 'scaleType: ImageView.ScaleType'] },
    CompoundButton: { pkg: 'android.widget', ext: 'Button', members: COMPOUND },
    CheckBox: { pkg: 'android.widget', ext: 'CompoundButton', members: [] },
    RadioButton: { pkg: 'android.widget', ext: 'CompoundButton', members: [] },
    RadioGroup: { pkg: 'android.widget', ext: 'ViewGroup', members: ['checkedRadioButtonId: Int', 'check(id: Int)', 'clearCheck()', 'setOnCheckedChangeListener(l: (RadioGroup, Int) -> Unit)'] },
    Switch: { pkg: 'android.widget', ext: 'CompoundButton', members: [] },
    ToggleButton: { pkg: 'android.widget', ext: 'CompoundButton', members: ['textOn: CharSequence', 'textOff: CharSequence'] },
    ProgressBar: { pkg: 'android.widget', ext: 'View', members: PROGRESS },
    SeekBar: { pkg: 'android.widget', ext: 'ProgressBar', members: ['setOnSeekBarChangeListener(l: SeekBar.OnSeekBarChangeListener)'], statics: ['OnSeekBarChangeListener'] },
    RatingBar: { pkg: 'android.widget', ext: 'ProgressBar', members: ['rating: Float', 'numStars: Int', 'stepSize: Float', 'setOnRatingBarChangeListener(l: (RatingBar, Float, Boolean) -> Unit)'] },
    Spinner: { pkg: 'android.widget', ext: 'View', members: ['adapter: SpinnerAdapter', 'selectedItem: Any', 'selectedItemPosition: Int', 'setSelection(position: Int)', 'onItemSelectedListener: AdapterView.OnItemSelectedListener'] },
    ListView: { pkg: 'android.widget', ext: 'ViewGroup', members: ['adapter: ListAdapter', 'setOnItemClickListener(l: (AdapterView<*>, View, Int, Long) -> Unit)'] },
    ArrayAdapter: { pkg: 'android.widget', members: ['add(item: T)', 'clear()', 'notifyDataSetChanged()', 'setDropDownViewResource(resource: Int)', 'count: Int'] },
    WebView: { pkg: 'android.webkit', ext: 'ViewGroup', members: ['loadUrl(url: String)', 'loadData(data: String, mimeType: String?, encoding: String?)', 'settings: WebSettings', 'goBack()', 'canGoBack(): Boolean', 'webViewClient: WebViewClient'] },
    CalendarView: { pkg: 'android.widget', ext: 'View', members: ['date: Long', 'setOnDateChangeListener(l: (CalendarView, Int, Int, Int) -> Unit)'] },
    TimePicker: { pkg: 'android.widget', ext: 'View', members: ['hour: Int', 'minute: Int', 'setIs24HourView(is24: Boolean)', 'setOnTimeChangedListener(l: (TimePicker, Int, Int) -> Unit)'] },
    NumberPicker: { pkg: 'android.widget', ext: 'View', members: ['value: Int', 'minValue: Int', 'maxValue: Int', 'setOnValueChangedListener(l: (NumberPicker, Int, Int) -> Unit)'] },
    SearchView: { pkg: 'android.widget', ext: 'View', members: ['query: CharSequence', 'queryHint: CharSequence', 'setOnQueryTextListener(l: SearchView.OnQueryTextListener)'] },
    LinearLayout: { pkg: 'android.widget', ext: 'ViewGroup', members: ['orientation: Int'] },
    FrameLayout: { pkg: 'android.widget', ext: 'ViewGroup', members: [] },
    ScrollView: { pkg: 'android.widget', ext: 'FrameLayout', members: ['smoothScrollTo(x: Int, y: Int)', 'fullScroll(direction: Int): Boolean'] },
    ConstraintLayout: { pkg: 'androidx.constraintlayout.widget', ext: 'ViewGroup', members: [] },
    RecyclerView: { pkg: 'androidx.recyclerview.widget', ext: 'ViewGroup', members: ['adapter: RecyclerView.Adapter<*>?', 'layoutManager: RecyclerView.LayoutManager?', 'scrollToPosition(position: Int)', 'addItemDecoration(decor: ItemDecoration)'] },
    LinearLayoutManager: { pkg: 'androidx.recyclerview.widget', members: [] },
    MaterialButton: { pkg: 'com.google.android.material.button', ext: 'Button', members: ['icon: Drawable?', 'cornerRadius: Int'] },
    MaterialSwitch: { pkg: 'com.google.android.material.materialswitch', ext: 'CompoundButton', members: [] },
    TextInputLayout: { pkg: 'com.google.android.material.textfield', ext: 'LinearLayout', members: ['error: CharSequence?', 'hint: CharSequence?', 'helperText: CharSequence?', 'editText: EditText?', 'isErrorEnabled: Boolean'] },
    TextInputEditText: { pkg: 'com.google.android.material.textfield', ext: 'EditText', members: [] },
    Chip: { pkg: 'com.google.android.material.chip', ext: 'CompoundButton', members: ['isCloseIconVisible: Boolean', 'setOnCloseIconClickListener(l: (View) -> Unit)'] },
    ChipGroup: { pkg: 'com.google.android.material.chip', ext: 'ViewGroup', members: ['checkedChipId: Int', 'isSingleSelection: Boolean'] },
    FloatingActionButton: { pkg: 'com.google.android.material.floatingactionbutton', ext: 'ImageButton', members: ['show()', 'hide()'] },
    MaterialCardView: { pkg: 'com.google.android.material.card', ext: 'FrameLayout', members: ['isChecked: Boolean', 'radius: Float', 'setCardBackgroundColor(color: Int)'] },
    MaterialToolbar: { pkg: 'com.google.android.material.appbar', ext: 'ViewGroup', members: ['title: CharSequence', 'subtitle: CharSequence', 'setNavigationOnClickListener(l: (View) -> Unit)'] },
    TabLayout: { pkg: 'com.google.android.material.tabs', ext: 'ViewGroup', members: ['selectedTabPosition: Int', 'addOnTabSelectedListener(l: TabLayout.OnTabSelectedListener)', 'newTab(): TabLayout.Tab'] },
    BottomNavigationView: { pkg: 'com.google.android.material.bottomnavigation', ext: 'ViewGroup', members: ['selectedItemId: Int', 'setOnItemSelectedListener(l: (MenuItem) -> Boolean)'] },
    Slider: { pkg: 'com.google.android.material.slider', ext: 'View', members: ['value: Float', 'valueFrom: Float', 'valueTo: Float', 'addOnChangeListener(l: (Slider, Float, Boolean) -> Unit)'] },
    Snackbar: { pkg: 'com.google.android.material.snackbar', members: ['show()', 'dismiss()', 'setAction(text: CharSequence, l: (View) -> Unit): Snackbar', 'setDuration(duration: Int): Snackbar'], statics: ['make(view: View, text: CharSequence, duration: Int): Snackbar', 'LENGTH_SHORT: Int', 'LENGTH_LONG: Int', 'LENGTH_INDEFINITE: Int'] },
    MaterialAlertDialogBuilder: { pkg: 'com.google.android.material.dialog', ext: 'AlertDialog.Builder', members: [] },

    AppCompatActivity: { pkg: 'androidx.appcompat.app', ext: 'Activity', members: ['supportActionBar: ActionBar?', 'setSupportActionBar(toolbar: Toolbar?)'] },
    Activity: {
      pkg: 'android.app', members: [
        'onCreate(savedInstanceState: Bundle?)', 'onStart()', 'onResume()', 'onPause()', 'onStop()', 'onDestroy()',
        'setContentView(layoutResID: Int)', 'findViewById<T>(id: Int): T', 'startActivity(intent: Intent)', 'finish()',
        'getString(resId: Int): String', 'getColor(id: Int): Int', 'intent: Intent', 'title: CharSequence', 'layoutInflater: LayoutInflater',
        'resources: Resources', 'applicationContext: Context', 'runOnUiThread(action: Runnable)', 'getSystemService(name: String): Any?',
        'getSharedPreferences(name: String, mode: Int): SharedPreferences', 'onBackPressedDispatcher: OnBackPressedDispatcher', 'setResult(resultCode: Int)'
      ]
    },
    AlertDialog: { pkg: 'androidx.appcompat.app', members: ['show()', 'dismiss()'], statics: ['Builder'] },
    'AlertDialog.Builder': { pkg: 'androidx.appcompat.app', members: ['setTitle(title: CharSequence): Builder', 'setMessage(message: CharSequence): Builder', 'setPositiveButton(text: CharSequence, l: (DialogInterface, Int) -> Unit): Builder', 'setNegativeButton(text: CharSequence, l: (DialogInterface, Int) -> Unit): Builder', 'setNeutralButton(text: CharSequence, l: ((DialogInterface, Int) -> Unit)?): Builder', 'setItems(items: Array<CharSequence>, l: (DialogInterface, Int) -> Unit): Builder', 'setCancelable(cancelable: Boolean): Builder', 'create(): AlertDialog', 'show(): AlertDialog'] },
    Toast: { pkg: 'android.widget', members: ['show()', 'cancel()', 'setGravity(gravity: Int, xOffset: Int, yOffset: Int)'], statics: ['makeText(context: Context, text: CharSequence, duration: Int): Toast', 'LENGTH_SHORT: Int', 'LENGTH_LONG: Int'] },
    Log: { pkg: 'android.util', statics: ['d(tag: String, msg: String): Int', 'i(tag: String, msg: String): Int', 'w(tag: String, msg: String): Int', 'e(tag: String, msg: String): Int', 'v(tag: String, msg: String): Int', 'wtf(tag: String, msg: String): Int'] },
    Intent: { pkg: 'android.content', members: ['putExtra(name: String, value: Any): Intent', 'getStringExtra(name: String): String?', 'getIntExtra(name: String, default: Int): Int', 'getBooleanExtra(name: String, default: Boolean): Boolean', 'action: String?', 'data: Uri?', 'setData(uri: Uri): Intent', 'addFlags(flags: Int): Intent'], statics: ['ACTION_VIEW: String', 'ACTION_SEND: String', 'ACTION_DIAL: String', 'EXTRA_TEXT: String', 'FLAG_ACTIVITY_NEW_TASK: Int', 'FLAG_ACTIVITY_CLEAR_TOP: Int', 'createChooser(target: Intent, title: CharSequence?): Intent'] },
    Bundle: { pkg: 'android.os', members: ['putString(key: String, value: String?)', 'getString(key: String): String?', 'putInt(key: String, value: Int)', 'getInt(key: String): Int'] },
    Handler: { pkg: 'android.os', members: ['post(r: Runnable): Boolean', 'postDelayed(r: Runnable, delayMillis: Long): Boolean', 'removeCallbacksAndMessages(token: Any?)'] },
    Looper: { pkg: 'android.os', statics: ['getMainLooper(): Looper', 'myLooper(): Looper?'] },
    Uri: { pkg: 'android.net', statics: ['parse(uriString: String): Uri'] },
    Color: { pkg: 'android.graphics', statics: ['RED: Int', 'GREEN: Int', 'BLUE: Int', 'BLACK: Int', 'WHITE: Int', 'GRAY: Int', 'YELLOW: Int', 'CYAN: Int', 'MAGENTA: Int', 'TRANSPARENT: Int', 'DKGRAY: Int', 'LTGRAY: Int', 'parseColor(colorString: String): Int', 'rgb(red: Int, green: Int, blue: Int): Int', 'argb(alpha: Int, red: Int, green: Int, blue: Int): Int'] },
    Context: { pkg: 'android.content', statics: ['VIBRATOR_SERVICE: String', 'MODE_PRIVATE: Int', 'SENSOR_SERVICE: String', 'LOCATION_SERVICE: String'] },
    SharedPreferences: { pkg: 'android.content', members: ['getString(key: String, def: String?): String?', 'getInt(key: String, def: Int): Int', 'getBoolean(key: String, def: Boolean): Boolean', 'edit(): SharedPreferences.Editor'] },
    Vibrator: { pkg: 'android.os', members: ['vibrate(milliseconds: Long)', 'cancel()', 'hasVibrator(): Boolean'] },
    Gravity: { pkg: 'android.view', statics: ['CENTER: Int', 'TOP: Int', 'BOTTOM: Int', 'START: Int', 'END: Int', 'CENTER_HORIZONTAL: Int', 'CENTER_VERTICAL: Int'] },
    LayoutInflater: { pkg: 'android.view', members: ['inflate(resource: Int, root: ViewGroup?, attachToRoot: Boolean): View'], statics: ['from(context: Context): LayoutInflater'] },
    MenuItem: { pkg: 'android.view', members: ['itemId: Int', 'title: CharSequence'] },
    ActivityResultContracts: { pkg: 'androidx.activity.result.contract', statics: ['StartActivityForResult', 'RequestPermission', 'GetContent'] },
    String: { pkg: 'kotlin', members: ['length: Int', 'isEmpty(): Boolean', 'isNotEmpty(): Boolean', 'isBlank(): Boolean', 'isNotBlank(): Boolean', 'trim(): String', 'uppercase(): String', 'lowercase(): String', 'toInt(): Int', 'toIntOrNull(): Int?', 'toDouble(): Double', 'toDoubleOrNull(): Double?', 'contains(other: CharSequence): Boolean', 'startsWith(prefix: String): Boolean', 'endsWith(suffix: String): Boolean', 'replace(oldValue: String, newValue: String): String', 'split(vararg delimiters: String): List<String>', 'substring(startIndex: Int, endIndex: Int): String', 'reversed(): String', 'padStart(length: Int, padChar: Char): String', 'format(vararg args: Any?): String', 'toString(): String', 'first(): Char', 'last(): Char'] },
    Editable: { pkg: 'android.text', members: ['toString(): String', 'clear()', 'length: Int', 'isEmpty(): Boolean'] },
    CharSequence: { pkg: 'kotlin', members: ['toString(): String', 'length: Int', 'isEmpty(): Boolean'] },
    Int: { pkg: 'kotlin', members: ['toString(): String', 'toFloat(): Float', 'toDouble(): Double', 'toLong(): Long', 'coerceIn(min: Int, max: Int): Int', 'coerceAtLeast(min: Int): Int', 'coerceAtMost(max: Int): Int', 'rem(other: Int): Int'] },
    Double: { pkg: 'kotlin', members: ['toString(): String', 'toInt(): Int', 'roundToInt(): Int'] },
    List: { pkg: 'kotlin.collections', members: ['size: Int', 'get(index: Int): E', 'isEmpty(): Boolean', 'contains(element: E): Boolean', 'indexOf(element: E): Int', 'first(): E', 'last(): E', 'forEach(action: (E) -> Unit)', 'map(transform: (E) -> R): List<R>', 'filter(predicate: (E) -> Boolean): List<E>', 'joinToString(separator: CharSequence): String', 'sorted(): List<E>', 'random(): E', 'sum(): Int'] },
    MutableList: { pkg: 'kotlin.collections', ext: 'List', members: ['add(element: E): Boolean', 'remove(element: E): Boolean', 'removeAt(index: Int): E', 'clear()', 'shuffle()'] },
    Random: { pkg: 'kotlin.random', statics: ['nextInt(until: Int): Int', 'nextInt(from: Int, until: Int): Int', 'nextBoolean(): Boolean', 'nextDouble(): Double'] },
    Math: { pkg: 'java.lang', statics: ['max(a: Int, b: Int): Int', 'min(a: Int, b: Int): Int', 'abs(a: Int): Int', 'sqrt(a: Double): Double', 'pow(a: Double, b: Double): Double', 'random(): Double', 'PI: Double'] }
  };

  /** Funkcje / klasy najwyższego poziomu dostępne bez kropki. */
  const GLOBALS = [
    { label: 'println', insert: 'println($0)', detail: '(message: Any?)', kind: 'fun' },
    { label: 'listOf', insert: 'listOf($0)', detail: '(vararg elements: T): List<T>', kind: 'fun' },
    { label: 'mutableListOf', insert: 'mutableListOf($0)', detail: '(vararg elements: T): MutableList<T>', kind: 'fun' },
    { label: 'mapOf', insert: 'mapOf($0)', detail: '(vararg pairs: Pair<K, V>): Map<K, V>', kind: 'fun' },
    { label: 'arrayOf', insert: 'arrayOf($0)', detail: '(vararg elements: T): Array<T>', kind: 'fun' },
    { label: 'repeat', insert: 'repeat($0) {\n    \n}', detail: '(times: Int, action: (Int) -> Unit)', kind: 'fun' },
    { label: 'require', insert: 'require($0)', detail: '(value: Boolean)', kind: 'fun' },
    { label: 'setContentView', insert: 'setContentView(R.layout.$0)', detail: '(layoutResID: Int)', kind: 'method' },
    { label: 'findViewById', insert: 'findViewById<$0>(R.id.)', detail: '<T : View>(id: Int): T', kind: 'method' },
    { label: 'startActivity', insert: 'startActivity($0)', detail: '(intent: Intent)', kind: 'method' },
    { label: 'getString', insert: 'getString(R.string.$0)', detail: '(resId: Int): String', kind: 'method' },
    { label: 'finish', insert: 'finish()', detail: '()', kind: 'method' },
    { label: 'runOnUiThread', insert: 'runOnUiThread {\n    $0\n}', detail: '(action: Runnable)', kind: 'method' },
    { label: 'layoutInflater', insert: 'layoutInflater', detail: 'LayoutInflater', kind: 'prop' },
    { label: 'intent', insert: 'intent', detail: 'Intent', kind: 'prop' },
    { label: 'title', insert: 'title', detail: 'CharSequence', kind: 'prop' }
  ];

  /** Szablony (Live Templates) – jak w IntelliJ. */
  const SNIPPETS = [
    { label: 'fun', insert: 'fun $0() {\n    \n}', detail: 'function' },
    { label: 'ifn', insert: 'if ($0 == null) {\n    \n}', detail: 'if null' },
    { label: 'ife', insert: 'if ($0) {\n    \n} else {\n    \n}', detail: 'if / else' },
    { label: 'for', insert: 'for (i in 0 until $0) {\n    \n}', detail: 'for loop' },
    { label: 'when', insert: 'when ($0) {\n    else -> {}\n}', detail: 'when expression' },
    { label: 'toast', insert: 'Toast.makeText(this, "$0", Toast.LENGTH_SHORT).show()', detail: 'Toast.makeText(...).show()', imports: ['android.widget.Toast'] },
    { label: 'logd', insert: 'Log.d("TAG", "$0")', detail: 'Log.d(TAG, msg)', imports: ['android.util.Log'] },
    { label: 'click', insert: 'setOnClickListener {\n    $0\n}', detail: 'setOnClickListener { }' },
    { label: 'intent', insert: 'startActivity(Intent(this, $0::class.java))', detail: 'start activity', imports: ['android.content.Intent'] },
    { label: 'dialog', insert: 'AlertDialog.Builder(this)\n    .setTitle("$0")\n    .setMessage("")\n    .setPositiveButton("OK", null)\n    .show()', detail: 'AlertDialog', imports: ['androidx.appcompat.app.AlertDialog'] },
    { label: 'snack', insert: 'Snackbar.make($0, "", Snackbar.LENGTH_SHORT).show()', detail: 'Snackbar', imports: ['com.google.android.material.snackbar.Snackbar'] },
    { label: 'postDelayed', insert: 'Handler(Looper.getMainLooper()).postDelayed({\n    $0\n}, 1000)', detail: 'Handler.postDelayed', imports: ['android.os.Handler', 'android.os.Looper'] },
    { label: 'oncreate', insert: 'override fun onCreate(savedInstanceState: Bundle?) {\n    super.onCreate(savedInstanceState)\n    $0\n}', detail: 'onCreate override', imports: ['android.os.Bundle'] },
    { label: 'binding', insert: 'binding = Activity$0Binding.inflate(layoutInflater)\nsetContentView(binding.root)', detail: 'ViewBinding' }
  ];

  /** Rozbiór sygnatury na element podpowiedzi. */
  function parseMember(sig) {
    sig = sig.trim();
    const nm = /^\w+/.exec(sig);
    if (!nm) return { label: sig, kind: 'prop', detail: '' };
    const name = nm[0];
    let i = name.length;
    if (sig[i] === '<') { let d = 0; for (; i < sig.length; i++) { if (sig[i] === '<') d++; else if (sig[i] === '>' && --d === 0) { i++; break; } } }
    let params = null;
    if (sig[i] === '(') {
      let d = 0; const st = i;
      for (; i < sig.length; i++) { if (sig[i] === '(') d++; else if (sig[i] === ')' && --d === 0) { i++; break; } }
      params = sig.slice(st + 1, i - 1);
    }
    const rm = /^\s*:\s*(.+)$/.exec(sig.slice(i));
    const ret = rm ? rm[1] : null;
    if (params !== null) {
      const isListener = /^(setOn|addOn|doOn|doAfter|setNavigationOn)/.test(name) && /->/.test(params);
      return {
        label: name, kind: 'method', detail: `(${params})` + (ret ? ': ' + ret : ''), type: ret || 'Unit',
        insert: isListener ? `${name} {\n    $0\n}` : (params ? `${name}($0)` : `${name}()`)
      };
    }
    if (!ret) return { label: name, kind: 'class', detail: 'class', insert: name };
    return { label: name, kind: /^[A-Z_]+$/.test(name) ? 'const' : 'prop', detail: ret, type: ret, insert: name };
  }

  function membersOf(cls, statics) {
    const out = [];
    const seen = new Set();
    let c = cls;
    let guard = 0;
    while (c && API[c] && guard++ < 10) {
      const list = statics ? (API[c].statics || []) : (API[c].members || []);
      list.forEach(s => { const it = parseMember(s); if (!seen.has(it.label + it.detail)) { seen.add(it.label + it.detail); out.push(it); } });
      if (statics) break;
      c = API[c].ext;
    }
    return out;
  }

  CC.androidApi = {
    API, GLOBALS, SNIPPETS, parseMember, membersOf,
    classNames() { return Object.keys(API).filter(k => !k.includes('.')); },
    importOf(cls) { return API[cls] && API[cls].pkg && !/^(kotlin|kotlin\.collections|kotlin\.text|kotlin\.ranges|kotlin\.sequences|kotlin\.io|java\.lang)$/.test(API[cls].pkg) ? `${API[cls].pkg}.${cls}` : null },
    has(cls) { return !!API[cls]; }
  };
})();
