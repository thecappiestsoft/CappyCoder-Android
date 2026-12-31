# CappyCoder Android

🌐 **Opis, zrzuty ekranu i wskazówki dla nauczycieli:** [CappyCoder Android na CappySoft.pl](https://cappysoft.pl/2026/11/29/cappycoder-android/)

<img src="assets/icons/logo.svg" width="96" alt="CappyCoder Android">

**PL** · Wizualne tworzenie aplikacji na Androida w **Kotlinie**, bezpośrednio w przeglądarce, w interfejsie wzorowanym na Android Studio. Projekty eksportujesz jako gotowy projekt Gradle do **Android Studio**, a plik APK zbudujesz w **GitHub Actions**.

**EN** · Build Android apps visually in **Kotlin**, right in your browser, with an Android Studio–style IDE. Export a ready Gradle project to **Android Studio** and build the APK with **GitHub Actions**.

© 2026 CappySoft.pl · MIT License

---

## Funkcje / Features

| | PL | EN |
|---|---|---|
| 🎨 | Edytor layoutów: **Code / Split / Design**, podgląd **Design / Blueprint**, wybór urządzenia, obrót, tryb nocny, język zasobów, powiększenie | Layout editor: **Code / Split / Design**, **Design / Blueprint** surfaces, device picker, rotation, night mode, locale, zoom |
| 🧲 | **Drag & drop**: przeciąganie z Palety na podgląd lub do drzewa komponentów, przenoszenie między kontenerami, zmiana kolejności, zmiana rozmiaru uchwytami, kotwice ograniczeń ConstraintLayout | **Drag & drop**: from the Palette onto the preview or Component Tree, moving between containers, reordering, resize handles, ConstraintLayout anchors |
| 🧩 | Ponad 60 kontrolek (Common, Text, Buttons, Widgets, Layouts, Containers, Helpers) renderowanych w stylu Material 3 | 60+ widgets (Common, Text, Buttons, Widgets, Layouts, Containers, Helpers) rendered in Material 3 style |
| 🛠️ | Panel **Attributes** podzielony na zakładki (Podstawowe, Układ, Tekst, Wygląd, Zachowanie, Ustawione, Wszystkie): id z refaktoryzacją kodu, Constraint Widget, marginesy, kolory, zasoby | **Attributes** panel split into tabs (Basic, Layout, Text, Appearance, Behavior, Set, All): id with code refactoring, Constraint Widget, margins, colors, resources |
| 🪶 | **„Skrzydełka”** na krawędziach paneli (Project, Running Devices, okna dolne, Paleta, Atrybuty), tryb skupienia, pełny ekran, zmiana czcionki edytora | Fold-out **“wings”** on panel edges (Project, Running Devices, bottom tools, Palette, Attributes), focus mode, full screen, editor font size |
| ⌨️ | Edytor kodu z **podświetlaniem składni** (Kotlin, XML, Gradle KTS, TOML, YAML), **podpowiedziami** (Ctrl+Spacja, klasy i funkcje projektu, parametry, `it`, R.id/R.string, ViewBinding), **szarymi sugestiami w linii** przyjmowanymi klawiszem Tab (lokalnie, bez AI), Znajdź/Zamień (Ctrl+F / Ctrl+R), Znajdź w plikach (Ctrl+Shift+F), Przejdź do deklaracji (Ctrl+B / Ctrl+klik), Alt+Enter | Code editor with **syntax highlighting**, **completion** (Ctrl+Space, project classes and functions, parameters, `it`, R.id/R.string, ViewBinding), **grey inline suggestions** accepted with Tab (local, no AI), Find/Replace, Find in Files, Go to Declaration (Ctrl+B / Ctrl+click), Alt+Enter |
| 📱 | **Emulator** (Running Devices) z interpreterem Kotlina: aktywności, Intent, ViewBinding, Toast, Snackbar, AlertDialog, RecyclerView, Handler, SharedPreferences, **korutyny** (`launch`, `delay`, `async`, `withContext`), **ViewModel**, **LiveData**, **StateFlow/Flow**, enum, sealed/data class, funkcje rozszerzające, operatory, czujniki, awarie z Logcat | **Emulator** (Running Devices) with a Kotlin interpreter: activities, Intents, ViewBinding, Toast, Snackbar, AlertDialog, RecyclerView, Handler, SharedPreferences, **coroutines** (`launch`, `delay`, `async`, `withContext`), **ViewModel**, **LiveData**, **StateFlow/Flow**, enums, sealed/data classes, extension functions, operators, sensors, crashes in Logcat |
| 🤖 | **Żywy Android**: ekran główny z aplikacjami systemowymi – przeglądarka (Chrome), Ustawienia (motyw, język, bateria), Aparat (kamera komputera), Zdjęcia, Kalkulator, Zegar (stoper, minutnik); ostatnie aplikacje, gesty (przesunięcie w górę, krawędź = wstecz), aplikacja ucznia działa w tle | **Living Android**: home screen with system apps – browser (Chrome), Settings (theme, language, battery), Camera (webcam), Photos, Calculator, Clock (stopwatch, timer); recents, gestures (swipe up, edge = back), the student's app keeps running in the background |
| 🔌 | **Telefon**: wykrywanie przez **WebUSB** (ADB) oraz **link podglądu i kod QR**, który uruchamia aplikację na telefonie na pełnym ekranie z prawdziwymi czujnikami; własne urządzenia w Device Manager | **Phone**: detection via **WebUSB** (ADB) and a **preview link / QR code** that runs the app full-screen on the phone with real sensors; custom devices in Device Manager |
| 🏗️ | **Walidacja projektu** (Lint jak w Android Studio: brakujące importy, puste/błędne atrybuty, brak `super.onCreate`, niezgodne typy…), „Napraw importy”, okna **Logcat**, **Build**, **Problems** (zakres: projekt/plik/błędy), **Terminal** (Tab, `cd`, `pwd`, `git status`, `./gradlew test`), **Device Manager** | **Project validation** (Android Studio–like Lint: missing imports, empty/invalid attributes, missing `super.onCreate`, type mismatches…), “Fix imports”, **Logcat**, **Build**, **Problems** (scope: project/file/errors), **Terminal** (Tab, `cd`, `pwd`, `git status`, `./gradlew test`), **Device Manager** |
| 📦 | **Eksport ZIP** z **Gradle Wrapper** (`gradlew` + jar) i wyborem wersji Android Studio: starsze (AGP 8.2, Kotlin 1.9, API 34), Ladybug+ (AGP 8.7, Kotlin 2.0, API 35) lub najnowsze (AGP 8.13, Kotlin 2.2, API 36); testy, `.gitignore`, workflow budujący APK; automatyczne dodanie brakujących importów | **ZIP export** with the **Gradle Wrapper** (`gradlew` + jar) and an Android Studio version choice: older (AGP 8.2, Kotlin 1.9, API 34), Ladybug+ (AGP 8.7, Kotlin 2.0, API 35) or newest (AGP 8.13, Kotlin 2.2, API 36); tests, `.gitignore`, APK workflow; missing imports added automatically |
| 🗂️ | **Moje projekty** (wiele projektów w IndexedDB: otwórz, zmień nazwę, duplikuj, usuń), pytanie o zapis przy nowym projekcie, 8 szablonów (Pusty, Licznik, Klikacz, Kalkulator, Lista zadań, Quiz, Logowanie, Wszystkie kontrolki) z tekstami EN, PL lub EN+PL | **My Projects** (multiple projects in IndexedDB: open, rename, duplicate, delete), save prompt before a new project, 8 templates (Empty, Counter, Clicker, Calculator, To-Do, Quiz, Login, All Widgets) with EN, PL or EN+PL texts |
| 🌗 | Motyw jasny / ciemny (przełącznik z samą ikoną), język **PL \| EN** (+ DE, ES, UK w menu obok), przewodnik „Jak zacząć” | Light / dark theme (icon-only toggle), **PL \| EN** language (+ DE, ES, UK in the menu next to it), “Getting started” guide |

## Uruchomienie / Running

Aplikacja nie ma zależności ani kroku budowania, to czyste HTML, CSS i JavaScript.
The app has no dependencies and no build step: plain HTML, CSS and JavaScript.

```bash
# dowolny serwer statyczny / any static server
python3 -m http.server 8080
# → http://localhost:8080
```

Można też otworzyć `index.html` bezpośrednio z dysku. Link podglądu na telefon działa jednak dopiero po publikacji (np. GitHub Pages).
You can also open `index.html` directly from disk, but the phone preview link only works once the app is published (e.g. on GitHub Pages).

## Publikacja na GitHub Pages / Publishing to GitHub Pages

1. Utwórz repozytorium i wypchnij zawartość tego folderu do gałęzi `main`.
   Create a repository and push this folder to the `main` branch.
2. **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. Workflow `.github/workflows/pages.yml` opublikuje stronę automatycznie.
   The `.github/workflows/pages.yml` workflow deploys the site automatically.

Alternatywnie / alternatively: **Source: Deploy from a branch → main / (root)** (plik `.nojekyll` jest już dodany / `.nojekyll` is included).

## Od projektu do APK / From project to APK

Przeglądarka nie potrafi uruchomić Gradle ani kompilatora Androida, dlatego:
A browser cannot run Gradle or the Android compiler, therefore:

1. **Build → Przygotuj APK / Prepare APK → Export ZIP** (wybierz wersję Android Studio / pick your Android Studio version).
2. **GitHub Actions**: wypchnij rozpakowany projekt do repozytorium. Workflow `build-apk.yml` zbuduje `app-debug.apk` i umieści go w *Actions → Artifacts*.
   Push the unpacked project to a repository. The `build-apk.yml` workflow builds `app-debug.apk` and puts it under *Actions → Artifacts*.
3. **Android Studio**: *File → Open…* → Run ▶ (emulator lub telefon przez USB / emulator or USB phone).
4. Instalacja / install: `adb install -r app-debug.apk`.

## Skróty / Shortcuts

| Skrót / Key | Akcja / Action |
|---|---|
| Shift+F10 | Uruchom / Run 'app' |
| Ctrl+F2 | Zatrzymaj / Stop |
| Ctrl+F9 | Walidacja projektu / Validate project |
| Ctrl+Space | Podpowiedzi / Completion |
| Tab | Przyjmij szarą sugestię / Accept inline suggestion |
| Ctrl+F · Ctrl+R · Ctrl+Shift+F | Znajdź · Zamień · Znajdź w plikach / Find · Replace · Find in Files |
| Ctrl+B · Ctrl+klik | Przejdź do deklaracji / Go to Declaration |
| Ctrl+←/→ | Skok po słowach (także przez koniec linii) / Word navigation |
| Ctrl + kółko · Ctrl+= / Ctrl+- / Ctrl+0 | Rozmiar czcionki edytora / Editor font size |
| Ctrl+Shift+O | Moje projekty / My Projects |
| Alt+1 · Ctrl+Shift+F12 | Okno Project · Tryb skupienia / Project window · Focus mode |
| Alt+Enter | Dodaj import / Add import |
| Ctrl+/ · Ctrl+D · Ctrl+Alt+L | Komentarz / Comment · Duplikuj / Duplicate · Formatuj / Reformat |
| Ctrl+Z / Ctrl+Y | Cofnij / ponów w projektancie / Undo / redo in designer |
| Del · ←↑→↓ · Alt+↑/↓ | Usuń / Delete · Przesuń w ConstraintLayout / Nudge in ConstraintLayout · Kolejność / Reorder |

## Struktura katalogów / Directory layout

```
index.html                 – szkielet IDE / IDE shell
manifest.webmanifest       – PWA
assets/icons/              – logo (SVG) i ikony PNG / logo (SVG) and PNG icons
css/
  variables.css            – kolory motywów IDE i składni / theme & syntax colors
  layout.css               – układ okien / window layout
  components.css           – przyciski, dialogi, panele / buttons, dialogs, panels
  editor.css               – edytor kodu / code editor
  designer.css             – edytor layoutów / layout editor
  widgets.css              – kontrolki Material 3 / Material 3 widgets
  emulator.css             – emulator
js/
  core/                    – util (h(), bus), i18n, theme, devices, qr (generator kodów QR)
  i18n/                    – pl.js, en.js, de.js, es.js, uk.js
  project/                 – templateSources (8 szablonów), templates (profile Gradle), gradleWrapper,
                             projectStore (IndexedDB), project, layoutXml, lint + lintRules, exporter, zip
  widgets/                 – renderer (układy i ograniczenia), views (wygląd), registry (paleta i atrybuty)
  editor/                  – highlight, androidApi, completion, codeEditor
  emulator/                – kotlinParser, kotlinInterpreter, kotlinStdlib (+Extra), kotlinAsync (korutyny, ViewModel,
                             LiveData, Flow), androidRuntime, emulator, systemApps (Chrome, Ustawienia, Aparat…)
  device/                  – WebUSB, link podglądu, Make/Build APK
  designer/                – layoutEditor, canvas (drag & drop), palette, componentTree, attributes
  ui/                      – ui (dialogi, menu), projectTree, tabs, toolWindows, actions, wings (skrzydełka)
  app.js                   – start, menu, pasek narzędzi / bootstrap, menus, toolbar
docs/ARCHITEKTURA.md       – opis architektury / architecture notes
```

Więcej: [docs/ARCHITEKTURA.md](docs/ARCHITEKTURA.md).

## Ograniczenia / Limitations

- Emulator **interpretuje** podzbiór Kotlina i API Androida, to szybki podgląd, a nie maszyna wirtualna ART. Korutyny działają (wywołania zawieszające na poziomie instrukcji i wyrażeń), ale Jetpack Compose, Room, Retrofit i inne biblioteki zewnętrzne nie są symulowane. Pełny projekt budujesz w Android Studio lub GitHub Actions.
  The emulator **interprets** a subset of Kotlin and the Android API: a fast preview, not an ART VM. Coroutines work (suspending calls at statement/expression level), but Jetpack Compose, Room, Retrofit and other third-party libraries are not simulated. Build the full project in Android Studio or GitHub Actions.
- Przeglądarka w emulatorze wyświetla strony w ramce `iframe`; witryny blokujące osadzanie otwiera przycisk „Otwórz w karcie przeglądarki”.
  The emulator browser shows pages in an `iframe`; sites that block embedding open via “Open in browser tab”.
- WebUSB działa w Chrome/Edge na komputerze. Wgrywanie APK odbywa się przez `adb` lub Android Studio.
  WebUSB works in desktop Chrome/Edge. APK installation is done via `adb` or Android Studio.
- Projekty są zapisywane w **IndexedDB** przeglądarki (Plik → Moje projekty). Kopię zapasową zrobisz eksportem ZIP.
  Projects are stored in the browser's **IndexedDB** (File → My Projects); use ZIP export for backups.

## Zgodność z Android Studio / Android Studio compatibility

Kod Kotlin wszystkich 8 szablonów jest sprawdzany prawdziwym kompilatorem Kotlin 2.0.21 (z wygenerowanymi klasami `R` i ViewBinding). Jeśli Android Studio zgłasza *„incompatible AGP version”*, wyeksportuj projekt ponownie z profilem „Starsze Android Studio”. Szczegóły i rozwiązywanie problemów są w `README.md` wewnątrz eksportowanego ZIP.
The Kotlin code of all 8 templates is checked with the real Kotlin 2.0.21 compiler (with generated `R` and ViewBinding classes). If Android Studio reports *“incompatible AGP version”*, re-export using the “Older Android Studio” profile. Troubleshooting is described in the `README.md` inside the exported ZIP.

## Program na Windows, macOS i Linux

Gotowe wersje, które działają bez internetu i przeglądarki, są w [wydaniach](https://github.com/thecappiestsoft/CappyCoder-Android/releases/latest). Nie mają płatnego podpisu, więc przy pierwszym uruchomieniu system pokaże ostrzeżenie.

Buduje je GitHub Actions z folderu [`desktop/`](desktop): podnieś wersję w `desktop/package.json`, scal zmianę i dodaj tag z tym samym numerem, np. `v1.0.1`. Paczki trafią do szkicu wydania.

## Dostępność

Stan dostępności (WCAG 2.2 AA) opisuje [DOSTEPNOSC.md](DOSTEPNOSC.md).
