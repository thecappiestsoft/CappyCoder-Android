# Architektura CappyCoder - Android

Aplikacja jest w 100% statyczna: zwykłe skrypty `<script>` ładowane w kolejności z `index.html`, bez bundlera i bez zależności. Dzięki temu działa na GitHub Pages i z pliku lokalnego. Wszystkie moduły rejestrują się w globalnej przestrzeni nazw `window.CC`.

## Przepływ danych

```
            ┌──────────────┐  file:changed  ┌───────────────┐
 Code ─────▶│ CC.project   │───────────────▶│ LayoutEditor  │── parse XML ──▶ drzewo węzłów
 editor     │ (pliki tekst)│◀───────────────│ (Design/Split)│◀─ commit() ─── serialize()
            └──────┬───────┘  set(path,txt) └───────┬───────┘
                   │ localStorage (autozapis)       │ CC.renderer.render()
                   ▼                                ▼
            CC.exporter (ZIP)              DOM podglądu (Material 3)
                   │
                   ▼
   AndroidRuntime + Interpreter Kotlina ─▶ Emulator (Running Devices)
```

* **Jedynym źródłem prawdy są treści plików** (`CC.project.files`). Edytor wizualny parsuje layout XML do drzewa `{uid, tag, attrs, children}`, a po każdej zmianie zapisuje go z powrotem (`CC.layoutXml.serialize`) w formacie i kolejności atrybutów zgodnej z Android Studio.
* Zdarzenia przechodzą przez szynę `CC.bus` (`file:changed`, `files:structure`, `project:loaded`, `lang`, `theme`, `logcat`, `problems`, `run:state`…).

## Moduły

| Katalog | Odpowiedzialność |
|---|---|
| `js/core` | `util.js` (funkcja `h()` do tworzenia DOM, ikony SVG, `store`), `i18n.js`, `theme.js`, `devices.js` |
| `js/project` | Szablony projektów i plików Gradle (`templates.js`), model projektu i zasobów (`project.js`), parser/serializer layoutów (`layoutXml.js`), Lint (`lint.js`), ZIP (`zip.js`, deflate przez `CompressionStream`), eksport/import i link podglądu (`exporter.js`) |
| `js/widgets` | `renderer.js`: wymiary dp/sp, zasoby (`@string`, `@color`, `?attr`), układy Linear/Frame/Grid/Table/Scroll oraz **solver ConstraintLayout** (łańcuchy spread/packed, bias, 0dp, Guideline; RelativeLayout jest mapowany na ograniczenia). `views.js`: wygląd i kontrolery (`el.cc`) każdej kontrolki. `registry.js`: paleta, typy atrybutów, „Common Attributes” |
| `js/editor` | Podświetlanie (`highlight.js`), baza API (`androidApi.js`), podpowiedzi z prostym wnioskowaniem typów (`completion.js`), edytor (`codeEditor.js`: textarea + warstwa podświetlenia) |
| `js/emulator` | **Lekser i parser Kotlina** → AST, **interpreter** (zakresy, lambdy, obiekty, when/if/try jako wyrażenia, szablony stringów, wyjątki), biblioteka standardowa (String/List/Map/Range, `let/apply/also`), **AndroidRuntime** (aktywności, widoki, binding, dialogi, timery, czujniki) oraz UI emulatora |
| `js/designer` | `layoutEditor.js` (tryby, historia cofania, schowek, operacje na węzłach), `canvas.js` (drag & drop, zaznaczenie, uchwyty, kotwice), `palette.js`, `componentTree.js`, `attributes.js` |
| `js/device` | WebUSB (ADB), link podglądu na telefon, Make Project / Build APK |
| `js/ui` | Dialogi i menu, drzewo projektu, karty, okna narzędziowe, akcje |

## Jak dodać nową kontrolkę

1. `js/widgets/views.js`: dodaj `def('NazwaKlasy', { render(R, node) { … return { el }; } })` (dla kontenerów ustaw `container: true`).
2. `js/widgets/registry.js`: dodaj pozycję do `PALETTE` (grupa, ikona, domyślne atrybuty) i opcjonalnie `COMMON`.
3. `css/widgets.css`: dodaj style (używaj zmiennych `--md-*`).
4. (opcjonalnie) `js/emulator/androidRuntime.js`, klasa `ViewProxy`: dodaj obsługę właściwości i listenerów w symulacji.
5. (opcjonalnie) `js/editor/androidApi.js`: dodaj członków klasy do podpowiedzi.

## Jak dodać tłumaczenie

Dodaj klucz do `js/i18n/pl.js` i `js/i18n/en.js`. W HTML użyj `data-i18n="klucz"`, a w JS `CC.t('klucz', {param})`.

## Symulacja: zakres i ograniczenia

Interpreter wykonuje kod aktywności bezpośrednio z AST. Obsługuje m.in. `findViewById`, ViewBinding (`ActivityXBinding.inflate`), `setOnClickListener` i inne listenery, `object : X {}` (np. `SeekBar.OnSeekBarChangeListener`, `CountDownTimer`), RecyclerView z własnym adapterem i ViewHolderem, `ArrayAdapter`, `Intent` z extras, `AlertDialog`, `Snackbar`, `Toast`, `Log`, `SharedPreferences`, `Handler.postDelayed`, `SensorManager`, `Vibrator`, `LocationManager` i uprawnienia (dialog). Nieobsługiwane API zgłaszają czytelny błąd w Logcat. Pętle nieskończone są przerywane jak ANR.
