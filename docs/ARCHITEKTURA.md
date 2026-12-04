# Architektura CappyCoder Android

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
| `js/core` | `util.js` (funkcja `h()` do tworzenia DOM, ikony SVG, `store`), `i18n.js`, `theme.js`, `devices.js` (+ urządzenia użytkownika), `qr.js` (kody QR: tryb bajtowy, korekcja L, wersje 1–40) |
| `js/project` | Źródła 8 szablonów z tekstami EN/PL (`templateSources.js`), profile zgodności Android Studio (`CC.profiles`: legacy/modern/newest) i pliki Gradle (`templates.js`), Gradle Wrapper (`gradleWrapper.js`), wiele projektów w IndexedDB (`projectStore.js`), reguły Lint zgodne z kompilatorem (`lintRules.js`: importy, atrybuty, typy, `super.onCreate`), model projektu i zasobów (`project.js`), parser/serializer layoutów (`layoutXml.js`), Lint (`lint.js`), ZIP (`zip.js`, deflate przez `CompressionStream`), eksport/import i link podglądu (`exporter.js`) |
| `js/widgets` | `renderer.js`: wymiary dp/sp, zasoby (`@string`, `@color`, `?attr`), układy Linear/Frame/Grid/Table/Scroll oraz **solver ConstraintLayout** (łańcuchy spread/packed, bias, 0dp, Guideline; RelativeLayout jest mapowany na ograniczenia). `views.js`: wygląd i kontrolery (`el.cc`) każdej kontrolki. `registry.js`: paleta, typy atrybutów, „Common Attributes” |
| `js/editor` | Podświetlanie (`highlight.js`), baza API (`androidApi.js`), podpowiedzi z prostym wnioskowaniem typów (`completion.js`), edytor (`codeEditor.js`: textarea + warstwa podświetlenia) |
| `js/emulator` | **Lekser i parser Kotlina** → AST, **interpreter** (zakresy, lambdy, obiekty, enum, sealed/nested, rozszerzenia, `super` w hierarchii, gettery/settery z `field`, etykiety pętli, operatory, vararg, Int 32-bit i Long, StackOverflowError), biblioteka standardowa (`kotlinStdlib.js` + `kotlinStdlibExtra.js`: Regex, trimIndent, sekwencje, komparatory, JSON, pakiety `kotlin.math.*`), **korutyny** (`kotlinAsync.js`: asynchroniczny wykonawca tego samego AST – `delay`, `withContext`, `async/await`, suspend fun, ViewModel, LiveData, StateFlow/Flow), **AndroidRuntime** oraz UI emulatora z **aplikacjami systemowymi** (`systemApps.js`) |
| `js/designer` | `layoutEditor.js` (tryby, historia cofania, schowek, operacje na węzłach), `canvas.js` (drag & drop, zaznaczenie, uchwyty, kotwice), `palette.js`, `componentTree.js`, `attributes.js` |
| `js/device` | WebUSB (ADB), link podglądu na telefon, Make Project / Build APK |
| `js/ui` | Dialogi i menu, drzewo projektu, karty, okna narzędziowe, akcje (Moje projekty, Znajdź w plikach), „skrzydełka” do zwijania paneli (`wings.js`) |

## Jak dodać nową kontrolkę

1. `js/widgets/views.js`: dodaj `def('NazwaKlasy', { render(R, node) { … return { el }; } })` (dla kontenerów ustaw `container: true`).
2. `js/widgets/registry.js`: dodaj pozycję do `PALETTE` (grupa, ikona, domyślne atrybuty) i opcjonalnie `COMMON`.
3. `css/widgets.css`: dodaj style (używaj zmiennych `--md-*`).
4. (opcjonalnie) `js/emulator/androidRuntime.js`, klasa `ViewProxy`: dodaj obsługę właściwości i listenerów w symulacji.
5. (opcjonalnie) `js/editor/androidApi.js`: dodaj członków klasy do podpowiedzi.

## Jak dodać tłumaczenie

Dodaj klucz do `js/i18n/pl.js` i `js/i18n/en.js` (oraz `de.js`, `es.js`, `uk.js`; brakujący klucz jest brany z angielskiego). W HTML użyj `data-i18n="klucz"`, a w JS `CC.t('klucz', {param})`. Nowy język: nowy plik w `js/i18n/`, znacznik `<script>` w `index.html` i kod w `langSwitch()` w `app.js`.

## Symulacja: zakres i ograniczenia

Interpreter wykonuje kod aktywności bezpośrednio z AST. Obsługuje m.in. `findViewById`, ViewBinding (`ActivityXBinding.inflate`), `setOnClickListener` i inne listenery, `object : X {}` (np. `SeekBar.OnSeekBarChangeListener`, `CountDownTimer`), RecyclerView z własnym adapterem i ViewHolderem, `ArrayAdapter`, `Intent` z extras, `AlertDialog`, `Snackbar`, `Toast`, `Log`, `SharedPreferences`, `Handler.postDelayed`, `SensorManager`, `Vibrator`, `LocationManager` i uprawnienia (dialog). Nieobsługiwane API zgłaszają czytelny błąd w Logcat. Pętle nieskończone są przerywane jak ANR, a zbyt głęboka rekurencja kończy się `StackOverflowError`.

### Korutyny

Interpreter jest synchroniczny, dlatego korutyny wykonuje `AsyncExec` (`kotlinAsync.js`): przechodzi te same węzły AST z `async/await`, ale tylko tam, gdzie poddrzewo zawiera wywołanie zawieszające (`delay`, `withContext`, `await`, `collect`, `emit` lub funkcję `suspend`). Pozostały kod wykonuje zwykły interpreter. Zadania (`Job`) są anulowane po zamknięciu aktywności (`lifecycleScope`) lub zatrzymaniu aplikacji.

### Aplikacje systemowe

`systemApps.js` tworzy warstwę `.emu-sys` nad ekranem: przeglądarka (iframe + historia), Ustawienia (motyw, język systemu, informacje), Aparat (`getUserMedia`), Zdjęcia, Kalkulator, Zegar. Klawisz Home przenosi aplikację ucznia w tło (`onPause/onStop`), a powrót z ekranu głównego lub z listy ostatnich wywołuje `onRestart/onStart/onResume`.
