/*
 * widgets/registry.js – Paleta kontrolek (jak w Android Studio) oraz metadane atrybutów
 * wykorzystywane przez panel "Attributes" i podpowiedzi XML.
 */
(function () {
  'use strict';
  const CC = window.CC;

  const M = 'com.google.android.material';
  const W = { w: 'wrap_content', h: 'wrap_content' };
  const MW = { w: 'match_parent', h: 'wrap_content' };
  const MM = { w: 'match_parent', h: 'match_parent' };

  /** Grupy palety (kolejność jak w Android Studio). */
  const GROUPS = ['common', 'text', 'buttons', 'widgets', 'layouts', 'containers', 'helpers'];

  /** Pozycje palety. icon = krótki znak w plakietce. */
  const PALETTE = [
    // Common
    { id: 'TextView', group: 'common', icon: 'Ab', tag: 'TextView', size: W, attrs: { 'android:text': 'TextView' } },
    { id: 'Button', group: 'common', icon: 'OK', tag: 'Button', size: W, attrs: { 'android:text': 'Button' } },
    { id: 'ImageView', group: 'common', icon: '▣', tag: 'ImageView', size: { w: '96dp', h: '96dp' }, attrs: { 'android:src': '@mipmap/ic_launcher' } },
    { id: 'RecyclerView', group: 'common', icon: '☰', tag: 'androidx.recyclerview.widget.RecyclerView', size: MM, attrs: {} },
    { id: 'FragmentContainerView', group: 'common', icon: '⧉', tag: 'androidx.fragment.app.FragmentContainerView', size: MM, attrs: {} },
    { id: 'ScrollView', group: 'common', icon: '⇕', tag: 'ScrollView', size: MM, attrs: {}, children: [{ tag: 'LinearLayout', size: MW, attrs: { 'android:orientation': 'vertical' } }] },
    { id: 'Switch', group: 'common', icon: '◐', tag: `${M}.materialswitch.MaterialSwitch`, size: W, attrs: { 'android:text': 'Switch' } },

    // Text
    { id: 'TextViewT', name: 'TextView', group: 'text', icon: 'Ab', tag: 'TextView', size: W, attrs: { 'android:text': 'TextView' } },
    { id: 'PlainText', group: 'text', icon: 'I_', tag: 'EditText', size: { w: '200dp', h: 'wrap_content' }, attrs: { 'android:ems': '10', 'android:inputType': 'text', 'android:hint': 'Name' } },
    { id: 'Password', group: 'text', icon: '**', tag: 'EditText', size: { w: '200dp', h: 'wrap_content' }, attrs: { 'android:ems': '10', 'android:inputType': 'textPassword', 'android:hint': 'Password' } },
    { id: 'PasswordNumeric', group: 'text', icon: '#*', tag: 'EditText', size: { w: '200dp', h: 'wrap_content' }, attrs: { 'android:ems': '10', 'android:inputType': 'numberPassword', 'android:hint': 'PIN' } },
    { id: 'Email', group: 'text', icon: '@', tag: 'EditText', size: { w: '200dp', h: 'wrap_content' }, attrs: { 'android:ems': '10', 'android:inputType': 'textEmailAddress', 'android:hint': 'E-mail' } },
    { id: 'Phone', group: 'text', icon: '☏', tag: 'EditText', size: { w: '200dp', h: 'wrap_content' }, attrs: { 'android:ems': '10', 'android:inputType': 'phone', 'android:hint': 'Phone' } },
    { id: 'PostalAddress', group: 'text', icon: '⌂', tag: 'EditText', size: { w: '200dp', h: 'wrap_content' }, attrs: { 'android:ems': '10', 'android:inputType': 'textPostalAddress', 'android:hint': 'Address' } },
    { id: 'MultilineText', group: 'text', icon: '¶', tag: 'EditText', size: { w: '200dp', h: 'wrap_content' }, attrs: { 'android:ems': '10', 'android:gravity': 'start|top', 'android:inputType': 'textMultiLine', 'android:lines': '3', 'android:hint': 'Notes' } },
    { id: 'Time', group: 'text', icon: '⏲', tag: 'EditText', size: { w: '200dp', h: 'wrap_content' }, attrs: { 'android:ems': '10', 'android:inputType': 'time', 'android:hint': 'Time' } },
    { id: 'Date', group: 'text', icon: '▦', tag: 'EditText', size: { w: '200dp', h: 'wrap_content' }, attrs: { 'android:ems': '10', 'android:inputType': 'date', 'android:hint': 'Date' } },
    { id: 'Number', group: 'text', icon: '12', tag: 'EditText', size: { w: '200dp', h: 'wrap_content' }, attrs: { 'android:ems': '10', 'android:inputType': 'number', 'android:hint': '0' } },
    { id: 'NumberDecimal', group: 'text', icon: '1.5', tag: 'EditText', size: { w: '200dp', h: 'wrap_content' }, attrs: { 'android:ems': '10', 'android:inputType': 'numberDecimal', 'android:hint': '0.0' } },
    { id: 'AutoCompleteTextView', group: 'text', icon: 'A…', tag: 'AutoCompleteTextView', size: { w: '200dp', h: 'wrap_content' }, attrs: { 'android:hint': 'Search…' } },
    { id: 'MultiAutoCompleteTextView', group: 'text', icon: 'A,', tag: 'MultiAutoCompleteTextView', size: { w: '200dp', h: 'wrap_content' }, attrs: { 'android:hint': 'Tags…' } },
    { id: 'CheckedTextView', group: 'text', icon: '✓A', tag: 'CheckedTextView', size: W, attrs: { 'android:text': 'CheckedTextView' } },
    { id: 'TextInputLayout', group: 'text', icon: '⌨', tag: `${M}.textfield.TextInputLayout`, size: MW, attrs: { 'android:hint': 'Hint', style: '@style/Widget.Material3.TextInputLayout.OutlinedBox' }, children: [{ tag: `${M}.textfield.TextInputEditText`, size: MW, attrs: {} }] },

    // Buttons
    { id: 'ButtonB', name: 'Button', group: 'buttons', icon: 'OK', tag: 'Button', size: W, attrs: { 'android:text': 'Button' } },
    { id: 'OutlinedButton', group: 'buttons', icon: '[ ]', tag: 'Button', size: W, attrs: { 'android:text': 'Button', style: '@style/Widget.Material3.Button.OutlinedButton' } },
    { id: 'TextButton', group: 'buttons', icon: 'Tx', tag: 'Button', size: W, attrs: { 'android:text': 'Button', style: '@style/Widget.Material3.Button.TextButton' } },
    { id: 'TonalButton', group: 'buttons', icon: 'Tn', tag: 'Button', size: W, attrs: { 'android:text': 'Button', style: '@style/Widget.Material3.Button.TonalButton' } },
    { id: 'ImageButton', group: 'buttons', icon: '▣', tag: 'ImageButton', size: W, attrs: { 'android:src': '@android:drawable/ic_menu_add', 'android:contentDescription': 'Add' } },
    { id: 'ChipGroup', group: 'buttons', icon: '⋯', tag: `${M}.chip.ChipGroup`, size: MW, attrs: {} },
    { id: 'Chip', group: 'buttons', icon: '◖◗', tag: `${M}.chip.Chip`, size: W, attrs: { 'android:text': 'Chip' } },
    { id: 'CheckBox', group: 'buttons', icon: '☑', tag: 'CheckBox', size: W, attrs: { 'android:text': 'CheckBox' } },
    { id: 'RadioGroup', group: 'buttons', icon: '◉◯', tag: 'RadioGroup', size: W, attrs: {}, children: [
      { tag: 'RadioButton', size: W, attrs: { 'android:text': 'Option 1', 'android:checked': 'true' } },
      { tag: 'RadioButton', size: W, attrs: { 'android:text': 'Option 2' } }] },
    { id: 'RadioButton', group: 'buttons', icon: '◉', tag: 'RadioButton', size: W, attrs: { 'android:text': 'RadioButton' } },
    { id: 'ToggleButton', group: 'buttons', icon: 'On', tag: 'ToggleButton', size: W, attrs: { 'android:textOn': 'ON', 'android:textOff': 'OFF' } },
    { id: 'SwitchB', name: 'Switch', group: 'buttons', icon: '◐', tag: `${M}.materialswitch.MaterialSwitch`, size: W, attrs: { 'android:text': 'Switch' } },
    { id: 'FloatingActionButton', group: 'buttons', icon: '+', tag: `${M}.floatingactionbutton.FloatingActionButton`, size: W, attrs: { 'android:contentDescription': 'Add', 'app:srcCompat': '@android:drawable/ic_input_add' } },
    { id: 'ExtendedFloatingActionButton', group: 'buttons', icon: '+A', tag: `${M}.floatingactionbutton.ExtendedFloatingActionButton`, size: W, attrs: { 'android:text': 'Create', 'app:icon': '@android:drawable/ic_input_add' } },

    // Widgets
    { id: 'View', group: 'widgets', icon: '□', tag: 'View', size: { w: '100dp', h: '100dp' }, attrs: { 'android:background': '#FF3DDC84' } },
    { id: 'ImageViewW', name: 'ImageView', group: 'widgets', icon: '▣', tag: 'ImageView', size: { w: '96dp', h: '96dp' }, attrs: { 'android:src': '@mipmap/ic_launcher' } },
    { id: 'WebView', group: 'widgets', icon: '🌐', tag: 'WebView', size: { w: 'match_parent', h: '300dp' }, attrs: {} },
    { id: 'VideoView', group: 'widgets', icon: '▶', tag: 'VideoView', size: { w: 'match_parent', h: '200dp' }, attrs: {} },
    { id: 'CalendarView', group: 'widgets', icon: '▦', tag: 'CalendarView', size: MW, attrs: {} },
    { id: 'DatePicker', group: 'widgets', icon: '📅', tag: 'DatePicker', size: W, attrs: {} },
    { id: 'TimePicker', group: 'widgets', icon: '◷', tag: 'TimePicker', size: W, attrs: {} },
    { id: 'NumberPicker', group: 'widgets', icon: '⇅', tag: 'NumberPicker', size: W, attrs: {} },
    { id: 'TextClock', group: 'widgets', icon: '12:', tag: 'TextClock', size: W, attrs: { 'android:textSize': '32sp' } },
    { id: 'ProgressBar', group: 'widgets', icon: '◌', tag: 'ProgressBar', size: W, attrs: {} },
    { id: 'ProgressBarH', name: 'ProgressBar (Horizontal)', group: 'widgets', icon: '▬', tag: 'ProgressBar', size: { w: '200dp', h: 'wrap_content' }, attrs: { style: '?android:attr/progressBarStyleHorizontal', 'android:progress': '50' } },
    { id: 'SeekBar', group: 'widgets', icon: '─●', tag: 'SeekBar', size: { w: '200dp', h: 'wrap_content' }, attrs: { 'android:progress': '30' } },
    { id: 'SeekBarDiscrete', name: 'SeekBar (Discrete)', group: 'widgets', icon: '·●·', tag: 'SeekBar', size: { w: '200dp', h: 'wrap_content' }, attrs: { style: '@style/Widget.AppCompat.SeekBar.Discrete', 'android:max': '10', 'android:progress': '3' } },
    { id: 'Slider', group: 'widgets', icon: '━●', tag: `${M}.slider.Slider`, size: { w: '200dp', h: 'wrap_content' }, attrs: { 'android:valueFrom': '0', 'android:valueTo': '100', 'android:value': '40' } },
    { id: 'RatingBar', group: 'widgets', icon: '★', tag: 'RatingBar', size: W, attrs: { 'android:rating': '3' } },
    { id: 'SearchView', group: 'widgets', icon: '⌕', tag: 'SearchView', size: MW, attrs: {} },
    { id: 'Divider', name: 'Divider (Horizontal)', group: 'widgets', icon: '—', tag: `${M}.divider.MaterialDivider`, size: MW, attrs: {} },

    // Layouts
    { id: 'ConstraintLayout', group: 'layouts', icon: '⊞', tag: 'androidx.constraintlayout.widget.ConstraintLayout', size: { w: 'match_parent', h: '200dp' }, attrs: {} },
    { id: 'LinearLayoutH', name: 'LinearLayout (horizontal)', group: 'layouts', icon: '⫼', tag: 'LinearLayout', size: MW, attrs: { 'android:orientation': 'horizontal' } },
    { id: 'LinearLayoutV', name: 'LinearLayout (vertical)', group: 'layouts', icon: '☰', tag: 'LinearLayout', size: MW, attrs: { 'android:orientation': 'vertical' } },
    { id: 'FrameLayout', group: 'layouts', icon: '▢', tag: 'FrameLayout', size: { w: 'match_parent', h: '150dp' }, attrs: {} },
    { id: 'TableLayout', group: 'layouts', icon: '▤', tag: 'TableLayout', size: MW, attrs: {}, children: [
      { tag: 'TableRow', size: MW, attrs: {} }, { tag: 'TableRow', size: MW, attrs: {} }] },
    { id: 'TableRow', group: 'layouts', icon: '▭', tag: 'TableRow', size: MW, attrs: {} },
    { id: 'GridLayout', group: 'layouts', icon: '⊟', tag: 'GridLayout', size: MW, attrs: { 'android:columnCount': '2' } },
    { id: 'RelativeLayout', group: 'layouts', icon: '⌗', tag: 'RelativeLayout', size: { w: 'match_parent', h: '150dp' }, attrs: {} },
    { id: 'Space', group: 'layouts', icon: '␣', tag: 'Space', size: { w: '16dp', h: '16dp' }, attrs: {} },

    // Containers
    { id: 'Spinner', group: 'containers', icon: '▾', tag: 'Spinner', size: { w: '200dp', h: 'wrap_content' }, attrs: {} },
    { id: 'RecyclerViewC', name: 'RecyclerView', group: 'containers', icon: '☰', tag: 'androidx.recyclerview.widget.RecyclerView', size: { w: 'match_parent', h: '250dp' }, attrs: {} },
    { id: 'ListView', group: 'containers', icon: '≡', tag: 'ListView', size: { w: 'match_parent', h: '250dp' }, attrs: {} },
    { id: 'GridView', group: 'containers', icon: '⊞', tag: 'GridView', size: { w: 'match_parent', h: '250dp' }, attrs: { 'android:numColumns': '3' } },
    { id: 'ScrollViewC', name: 'ScrollView', group: 'containers', icon: '⇕', tag: 'ScrollView', size: { w: 'match_parent', h: '200dp' }, attrs: {}, children: [{ tag: 'LinearLayout', size: MW, attrs: { 'android:orientation': 'vertical' } }] },
    { id: 'HorizontalScrollView', group: 'containers', icon: '⇔', tag: 'HorizontalScrollView', size: MW, attrs: {}, children: [{ tag: 'LinearLayout', size: W, attrs: { 'android:orientation': 'horizontal' } }] },
    { id: 'NestedScrollView', group: 'containers', icon: '⇕', tag: 'androidx.core.widget.NestedScrollView', size: { w: 'match_parent', h: '200dp' }, attrs: {}, children: [{ tag: 'LinearLayout', size: MW, attrs: { 'android:orientation': 'vertical' } }] },
    { id: 'ViewPager2', group: 'containers', icon: '⇆', tag: 'androidx.viewpager2.widget.ViewPager2', size: { w: 'match_parent', h: '200dp' }, attrs: {} },
    { id: 'CardView', group: 'containers', icon: '▭', tag: `${M}.card.MaterialCardView`, size: MW, attrs: {}, children: [{ tag: 'TextView', size: MW, attrs: { 'android:padding': '16dp', 'android:text': 'Card content' } }] },
    { id: 'AppBarLayout', group: 'containers', icon: '▔', tag: `${M}.appbar.AppBarLayout`, size: MW, attrs: {}, children: [{ tag: `${M}.appbar.MaterialToolbar`, size: { w: 'match_parent', h: '?attr/actionBarSize' }, attrs: { 'app:title': 'Title' } }] },
    { id: 'Toolbar', group: 'containers', icon: '▔', tag: `${M}.appbar.MaterialToolbar`, size: { w: 'match_parent', h: '?attr/actionBarSize' }, attrs: { 'app:title': 'Title' } },
    { id: 'TabLayout', group: 'containers', icon: '⊓', tag: `${M}.tabs.TabLayout`, size: MW, attrs: {}, children: [
      { tag: `${M}.tabs.TabItem`, size: W, attrs: { 'android:text': 'Tab 1' } },
      { tag: `${M}.tabs.TabItem`, size: W, attrs: { 'android:text': 'Tab 2' } },
      { tag: `${M}.tabs.TabItem`, size: W, attrs: { 'android:text': 'Tab 3' } }] },
    { id: 'TabItem', group: 'containers', icon: '⊓', tag: `${M}.tabs.TabItem`, size: W, attrs: { 'android:text': 'Tab' } },
    { id: 'BottomNavigationView', group: 'containers', icon: '▁', tag: `${M}.bottomnavigation.BottomNavigationView`, size: MW, attrs: {} },
    { id: 'include', name: '<include>', group: 'containers', icon: '⤓', tag: 'include', size: MW, attrs: { layout: '@layout/activity_main' } },

    // Helpers (ConstraintLayout)
    { id: 'GuidelineV', name: 'Guideline (Vertical)', group: 'helpers', icon: '┆', tag: 'androidx.constraintlayout.widget.Guideline', size: W, attrs: { 'android:orientation': 'vertical', 'app:layout_constraintGuide_percent': '0.5' } },
    { id: 'GuidelineH', name: 'Guideline (Horizontal)', group: 'helpers', icon: '┄', tag: 'androidx.constraintlayout.widget.Guideline', size: W, attrs: { 'android:orientation': 'horizontal', 'app:layout_constraintGuide_percent': '0.5' } },
    { id: 'Barrier', group: 'helpers', icon: '▕', tag: 'androidx.constraintlayout.widget.Barrier', size: W, attrs: { 'app:barrierDirection': 'end' } },
    { id: 'Group', group: 'helpers', icon: '⊂', tag: 'androidx.constraintlayout.widget.Group', size: W, attrs: {} }
  ];

  /* ---------- Typy atrybutów (edytory w panelu Attributes) ---------- */
  const DIM = { type: 'dim' };
  const COLOR = { type: 'color' };
  const STR = { type: 'string' };
  const BOOL = { type: 'enum', options: ['', 'true', 'false'] };
  const SIZE = { type: 'enum', edit: true, options: ['wrap_content', 'match_parent', '0dp', '48dp', '100dp', '200dp'] };
  const GRAV = { type: 'enum', edit: true, options: ['', 'start', 'center', 'end', 'top', 'bottom', 'center_horizontal', 'center_vertical', 'start|center_vertical', 'end|center_vertical', 'center_horizontal|top', 'center_horizontal|bottom'] };

  const ATTR_TYPES = {
    'android:id': { type: 'id' },
    'android:layout_width': SIZE,
    'android:layout_height': SIZE,
    'android:text': STR, 'android:hint': STR, 'android:contentDescription': STR, 'android:textOn': STR, 'android:textOff': STR,
    'app:title': STR, 'app:helperText': STR, 'app:queryHint': STR,
    'android:textSize': { type: 'enum', edit: true, options: ['', '12sp', '14sp', '16sp', '18sp', '20sp', '24sp', '28sp', '32sp', '48sp'] },
    'android:textColor': COLOR, 'android:background': COLOR, 'android:backgroundTint': COLOR, 'app:backgroundTint': COLOR,
    'android:tint': COLOR, 'app:tint': COLOR, 'app:cardBackgroundColor': COLOR, 'app:strokeColor': COLOR, 'app:titleTextColor': COLOR,
    'android:textStyle': { type: 'enum', options: ['', 'normal', 'bold', 'italic', 'bold|italic'] },
    'android:textAlignment': { type: 'enum', options: ['', 'viewStart', 'center', 'viewEnd', 'textStart', 'textEnd'] },
    'android:textAppearance': { type: 'enum', edit: true, options: ['', '@style/TextAppearance.Material3.DisplaySmall', '@style/TextAppearance.Material3.HeadlineLarge', '@style/TextAppearance.Material3.HeadlineMedium', '@style/TextAppearance.Material3.HeadlineSmall', '@style/TextAppearance.Material3.TitleLarge', '@style/TextAppearance.Material3.TitleMedium', '@style/TextAppearance.Material3.BodyLarge', '@style/TextAppearance.Material3.BodyMedium', '@style/TextAppearance.Material3.BodySmall', '@style/TextAppearance.Material3.LabelLarge'] },
    'android:fontFamily': { type: 'enum', edit: true, options: ['', 'sans-serif', 'sans-serif-medium', 'serif', 'monospace'] },
    'android:visibility': { type: 'enum', options: ['', 'visible', 'invisible', 'gone'] },
    'android:orientation': { type: 'enum', options: ['', 'vertical', 'horizontal'] },
    'android:gravity': GRAV, 'android:layout_gravity': GRAV,
    'android:inputType': { type: 'enum', edit: true, options: ['', 'text', 'textPassword', 'textEmailAddress', 'textMultiLine', 'textCapSentences', 'number', 'numberDecimal', 'numberPassword', 'phone', 'date', 'time', 'textPostalAddress', 'textUri'] },
    'android:scaleType': { type: 'enum', options: ['', 'fitCenter', 'centerCrop', 'centerInside', 'center', 'fitXY', 'fitStart', 'fitEnd'] },
    'android:src': { type: 'drawable' }, 'app:srcCompat': { type: 'drawable' }, 'app:icon': { type: 'drawable' },
    'android:checked': BOOL, 'android:enabled': BOOL, 'android:clickable': BOOL, 'android:indeterminate': BOOL, 'android:textAllCaps': BOOL,
    'android:isIndicator': BOOL, 'android:singleLine': BOOL, 'android:focusable': BOOL, 'app:closeIconVisible': BOOL, 'android:checkable': BOOL,
    'android:layout_weight': { type: 'number' }, 'android:max': { type: 'number' }, 'android:progress': { type: 'number' }, 'android:min': { type: 'number' },
    'android:rating': { type: 'number' }, 'android:numStars': { type: 'number' }, 'android:stepSize': { type: 'number' }, 'android:maxLines': { type: 'number' },
    'android:lines': { type: 'number' }, 'android:ems': { type: 'number' }, 'android:columnCount': { type: 'number' }, 'android:alpha': { type: 'number' },
    'android:rotation': { type: 'number' }, 'android:value': { type: 'number' }, 'android:valueFrom': { type: 'number' }, 'android:valueTo': { type: 'number' },
    'android:padding': DIM, 'android:paddingStart': DIM, 'android:paddingEnd': DIM, 'android:paddingTop': DIM, 'android:paddingBottom': DIM,
    'android:paddingHorizontal': DIM, 'android:paddingVertical': DIM,
    'android:layout_margin': DIM, 'android:layout_marginStart': DIM, 'android:layout_marginEnd': DIM, 'android:layout_marginTop': DIM, 'android:layout_marginBottom': DIM,
    'android:layout_marginHorizontal': DIM, 'android:layout_marginVertical': DIM,
    'android:elevation': DIM, 'app:cardCornerRadius': DIM, 'app:cardElevation': DIM, 'app:cornerRadius': DIM, 'android:minHeight': DIM, 'android:minWidth': DIM,
    'style': { type: 'enum', edit: true, options: ['', '@style/Widget.Material3.Button', '@style/Widget.Material3.Button.OutlinedButton', '@style/Widget.Material3.Button.TextButton', '@style/Widget.Material3.Button.TonalButton', '@style/Widget.Material3.Button.ElevatedButton', '?android:attr/progressBarStyleHorizontal', '@style/Widget.Material3.TextInputLayout.OutlinedBox', '@style/Widget.Material3.TextInputLayout.FilledBox', '@style/Widget.Material3.Chip.Filter'] },
    'android:entries': { type: 'string' },
    'app:fabSize': { type: 'enum', options: ['', 'normal', 'mini', 'auto'] },
    'app:layout_constraintHorizontal_bias': { type: 'number' }, 'app:layout_constraintVertical_bias': { type: 'number' },
    'app:layout_constraintHorizontal_chainStyle': { type: 'enum', options: ['', 'spread', 'spread_inside', 'packed'] },
    'app:layout_constraintVertical_chainStyle': { type: 'enum', options: ['', 'spread', 'spread_inside', 'packed'] }
  };

  /** "Common Attributes" dla poszczególnych kontrolek. */
  const TEXT_COMMON = ['android:text', 'android:textAppearance', 'android:textSize', 'android:textColor', 'android:textStyle', 'android:textAlignment', 'android:fontFamily'];
  const COMMON = {
    TextView: [...TEXT_COMMON, 'android:gravity', 'android:maxLines', 'android:background'],
    Button: ['style', ...TEXT_COMMON, 'android:backgroundTint', 'app:icon', 'app:cornerRadius', 'android:enabled'],
    EditText: ['android:hint', 'android:text', 'android:inputType', 'android:textSize', 'android:textColor', 'android:ems', 'android:lines', 'android:gravity'],
    TextInputLayout: ['android:hint', 'style', 'app:helperText'],
    ImageView: ['android:src', 'android:scaleType', 'android:contentDescription', 'android:tint', 'android:background'],
    ImageButton: ['android:src', 'android:contentDescription', 'android:background', 'android:tint'],
    CheckBox: ['android:text', 'android:checked', 'android:textSize', 'android:textColor', 'android:enabled'],
    RadioButton: ['android:text', 'android:checked', 'android:textSize', 'android:enabled'],
    MaterialSwitch: ['android:text', 'android:checked', 'android:textSize', 'android:enabled'],
    ToggleButton: ['android:textOn', 'android:textOff', 'android:checked'],
    Chip: ['android:text', 'style', 'android:checkable', 'android:checked', 'app:closeIconVisible'],
    LinearLayout: ['android:orientation', 'android:gravity', 'android:padding', 'android:background'],
    RadioGroup: ['android:orientation', 'android:checkedButton'],
    ConstraintLayout: ['android:padding', 'android:background'],
    FrameLayout: ['android:padding', 'android:background'],
    GridLayout: ['android:columnCount', 'android:orientation', 'android:padding'],
    ProgressBar: ['style', 'android:progress', 'android:max', 'android:indeterminate'],
    SeekBar: ['android:progress', 'android:max', 'style'],
    Slider: ['android:valueFrom', 'android:valueTo', 'android:value', 'android:stepSize'],
    RatingBar: ['android:numStars', 'android:rating', 'android:stepSize', 'android:isIndicator'],
    Spinner: ['android:entries'],
    ListView: ['android:entries'],
    MaterialCardView: ['app:cardCornerRadius', 'app:cardElevation', 'app:cardBackgroundColor', 'app:strokeColor'],
    MaterialToolbar: ['app:title', 'app:titleTextColor', 'android:background'],
    FloatingActionButton: ['app:srcCompat', 'app:fabSize', 'app:backgroundTint', 'android:contentDescription'],
    ExtendedFloatingActionButton: ['android:text', 'app:icon'],
    View: ['android:background', 'android:alpha'],
    TextClock: [...TEXT_COMMON],
    include: ['layout']
  };
  COMMON.MaterialButton = COMMON.Button;
  COMMON.Switch = COMMON.SwitchCompat = COMMON.MaterialSwitch;
  COMMON.TextInputEditText = COMMON.AutoCompleteTextView = COMMON.EditText;
  COMMON.CheckedTextView = COMMON.TextView;
  COMMON.TableLayout = COMMON.TableRow = COMMON.LinearLayout;
  COMMON.RelativeLayout = COMMON.FrameLayout;
  COMMON.Toolbar = COMMON.MaterialToolbar;
  COMMON.CardView = COMMON.MaterialCardView;
  COMMON.GridView = COMMON.ListView;

  /** Wszystkie znane atrybuty do podpowiedzi w XML. */
  const ALL_ATTRS = [...new Set([
    ...Object.keys(ATTR_TYPES),
    'android:layout_alignParentTop', 'android:layout_alignParentBottom', 'android:layout_alignParentStart', 'android:layout_alignParentEnd',
    'android:layout_centerInParent', 'android:layout_centerHorizontal', 'android:layout_centerVertical', 'android:layout_below', 'android:layout_above',
    'android:layout_toEndOf', 'android:layout_toStartOf', 'android:layout_columnSpan', 'android:layout_rowSpan', 'android:checkedButton',
    'android:drawableStart', 'android:drawableEnd', 'android:drawablePadding', 'android:letterSpacing', 'android:lineSpacingExtra', 'android:ellipsize',
    'android:imeOptions', 'android:maxLength', 'android:autofillHints', 'android:importantForAccessibility', 'android:onClick', 'android:tag',
    'app:layout_constraintStart_toStartOf', 'app:layout_constraintStart_toEndOf', 'app:layout_constraintEnd_toEndOf', 'app:layout_constraintEnd_toStartOf',
    'app:layout_constraintTop_toTopOf', 'app:layout_constraintTop_toBottomOf', 'app:layout_constraintBottom_toBottomOf', 'app:layout_constraintBottom_toTopOf',
    'app:layout_constraintBaseline_toBaselineOf', 'app:layout_constraintDimensionRatio', 'app:layout_constraintWidth_percent', 'app:layout_constraintGuide_percent',
    'app:layout_constraintGuide_begin', 'app:layout_constraintGuide_end', 'app:menu', 'app:navigationIcon', 'app:layoutManager', 'app:barrierDirection',
    'app:constraint_referenced_ids', 'app:checkedChip', 'app:singleSelection', 'app:singleLine', 'app:chipIcon',
    'tools:text', 'tools:context', 'tools:listitem', 'tools:visibility', 'tools:srcCompat', 'tools:ignore', 'tools:layout'
  ])].sort();

  /** Klasy Kotlin dla znaczników XML (ViewBinding / findViewById). */
  function kotlinClassOf(tag) {
    const s = CC.layoutXml.shortTag(tag);
    const map = { MaterialSwitch: 'MaterialSwitch', include: 'View', merge: 'View' };
    return map[s] || s;
  }

  CC.widgets = {
    GROUPS, PALETTE, ATTR_TYPES, COMMON, ALL_ATTRS, kotlinClassOf,

    paletteItem(id) { return PALETTE.find(p => p.id === id); },

    /** Układ do <include>: inny niż edytowany; gdy brak – tworzy content_main.xml. */
    includeTarget() {
      const cur = CC.tabs && CC.tabs.active ? (/\/layout[\w-]*\/(\w+)\.xml$/.exec(CC.tabs.active) || [])[1] : null;
      const other = CC.project.layouts().find(l => l !== cur && !/^activity_/.test(l)) || CC.project.layouts().find(l => l !== cur && !CC.project.activityOfLayout(l));
      if (other) return other;
      let name = 'content_main', i = 2;
      while (CC.project.layouts().includes(name)) name = 'content_main' + i++;
      const NS = 'xmlns:android="http://schemas.android.com/apk/res/android"';
      CC.project.set(CC.project.layoutPath(name), `<?xml version="1.0" encoding="utf-8"?>\n<LinearLayout ${NS}\n    android:layout_width="match_parent"\n    android:layout_height="wrap_content"\n    android:orientation="vertical"\n    android:padding="16dp">\n\n    <TextView\n        android:layout_width="wrap_content"\n        android:layout_height="wrap_content"\n        android:text="@string/app_name" />\n\n</LinearLayout>\n`, 'designer');
      CC.bus.emit('files:structure');
      CC.bus.emit('status', CC.t('status.createdInclude', { name }));
      return name;
    },

    /** Tworzy węzeł z pozycji palety (z unikalnym id). */
    createNode(item, root) {
      const make = (spec, withId) => {
        const node = { uid: CC.util.uid(), tag: spec.tag, attrs: {}, children: [] };
        if (withId && spec.tag !== 'include') {
          const base = CC.layoutXml.shortTag(spec.tag).replace(/^Material/, '').replace(/^AppCompat/, '');
          node.attrs['android:id'] = '@+id/' + CC.layoutXml.uniqueId(root, base);
        }
        node.attrs['android:layout_width'] = spec.size.w;
        node.attrs['android:layout_height'] = spec.size.h;
        Object.assign(node.attrs, spec.attrs);
        return node;
      };
      const node = make(item, true);
      if (item.tag === 'include') node.attrs.layout = '@layout/' + CC.widgets.includeTarget();
      (item.children || []).forEach(c => {
        // każde dziecko dostaje własne unikalne id (liczone z już dodanymi)
        const tmpRoot = { uid: 'tmp', tag: 'x', attrs: {}, children: [root, node] };
        const child = make(c, false);
        if (c.tag !== 'TableRow' && !/LinearLayout|TabItem/.test(c.tag)) {
          const base = CC.layoutXml.shortTag(c.tag).replace(/^Material/, '');
          child.attrs = Object.assign({ 'android:id': '@+id/' + CC.layoutXml.uniqueId(tmpRoot, base) }, child.attrs);
        }
        node.children.push(child);
      });
      return node;
    }
  };
})();
