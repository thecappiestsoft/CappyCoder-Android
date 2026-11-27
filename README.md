# CappyCoder - Android

<img src="assets/icons/logo.svg" width="96" alt="CappyCoder - Android">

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
| 🛠️ | Panel **Attributes**: id (z refaktoryzacją kodu Kotlin), Constraint Widget, marginesy, kolory, zasoby, „Extract string resource” | **Attributes** panel: id (with Kotlin refactoring), Constraint Widget, margins, colors, resources, “Extract string resource” |
| ⌨️ | Edytor kodu z **podświetlaniem składni** (Kotlin, XML, Gradle KTS, TOML, YAML) i **podpowiedziami** (Ctrl+Spacja, automatyczne importy, Alt+Enter, Live Templates, R.id/R.string, ViewBinding) | Code editor with **syntax highlighting** (Kotlin, XML, Gradle KTS, TOML, YAML) and **completion** (Ctrl+Space, auto-imports, Alt+Enter, live templates, R.id/R.string, ViewBinding) |
| 📱 | **Emulator** (Running Devices) z interpreterem Kotlina: aktywności, Intent, ViewBinding, Toast, Snackbar, AlertDialog, RecyclerView, CountDownTimer, Handler, SharedPreferences, czujniki, wibracje, lokalizacja, awarie z Logcat | **Emulator** (Running Devices) with a Kotlin interpreter: activities, Intents, ViewBinding, Toast, Snackbar, AlertDialog, RecyclerView, CountDownTimer, Handler, SharedPreferences, sensors, vibration, location, crashes in Logcat |
| 🔌 | **Telefon**: wykrywanie przez **WebUSB** (ADB) oraz **link podglądu**, który uruchamia aplikację na telefonie z prawdziwymi czujnikami | **Phone**: detection via **WebUSB** (ADB) and a **preview link** that runs the app on the phone with real sensors |
| 🏗️ | **Make Project** (walidacja jak Gradle/Lint), okna **Logcat**, **Build**, **Problems**, **Terminal**, **Device Manager** | **Make Project** (Gradle/Lint-like validation), **Logcat**, **Build**, **Problems**, **Terminal**, **Device Manager** |
| 📦 | **Eksport ZIP** gotowy do Android Studio (AGP 8.7, Kotlin 2.0, Gradle 8.9, compileSdk 35, Version Catalog) z workflow budującym APK; import ZIP | **ZIP export** ready for Android Studio (AGP 8.7, Kotlin 2.0, Gradle 8.9, compileSdk 35, Version Catalog) with an APK workflow; ZIP import |
| 🌗 | Motyw jasny / ciemny (przełącznik z samą ikoną), język **PL / EN** | Light / dark theme (icon-only toggle), **PL / EN** language |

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

1. **Build → Build APK → Export ZIP**.
2. **GitHub Actions**: wypchnij rozpakowany projekt do repozytorium. Workflow `build-apk.yml` zbuduje `app-debug.apk` i umieści go w *Actions → Artifacts*.
   Push the unpacked project to a repository. The `build-apk.yml` workflow builds `app-debug.apk` and puts it under *Actions → Artifacts*.
3. **Android Studio**: *File → Open…* → Run ▶ (emulator lub telefon przez USB / emulator or USB phone).
4. Instalacja / install: `adb install -r app-debug.apk`.

## Skróty / Shortcuts

| Skrót / Key | Akcja / Action |
|---|---|
| Shift+F10 | Uruchom / Run 'app' |
| Ctrl+F2 | Zatrzymaj / Stop |
| Ctrl+F9 | Make Project |
| Ctrl+Space | Podpowiedzi / Completion |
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
  core/                    – util (h(), bus), i18n, theme, devices
  i18n/                    – pl.js, en.js
  project/                 – templates, project, layoutXml, lint, exporter, zip
  widgets/                 – renderer (układy i ograniczenia), views (wygląd), registry (paleta i atrybuty)
  editor/                  – highlight, androidApi, completion, codeEditor
  emulator/                – kotlinParser, kotlinInterpreter, kotlinStdlib, androidRuntime, emulator
  device/                  – WebUSB, link podglądu, Make/Build APK
  designer/                – layoutEditor, canvas (drag & drop), palette, componentTree, attributes
  ui/                      – ui (dialogi, menu), projectTree, tabs, toolWindows, actions
  app.js                   – start, menu, pasek narzędzi / bootstrap, menus, toolbar
docs/ARCHITEKTURA.md       – opis architektury / architecture notes
```

Więcej: [docs/ARCHITEKTURA.md](docs/ARCHITEKTURA.md).

## Ograniczenia / Limitations

- Emulator **interpretuje** podzbiór Kotlina i API Androida, to szybki podgląd, a nie maszyna wirtualna ART. Biblioteki zewnętrzne, coroutines (`delay`), Jetpack Compose, Room czy Retrofit nie są symulowane. Pełny projekt budujesz w Android Studio lub GitHub Actions.
  The emulator **interprets** a subset of Kotlin and the Android API: a fast preview, not an ART VM. Third-party libraries, coroutines (`delay`), Jetpack Compose, Room or Retrofit are not simulated. Build the full project in Android Studio or GitHub Actions.
- WebUSB działa w Chrome/Edge na komputerze. Wgrywanie APK odbywa się przez `adb` lub Android Studio.
  WebUSB works in desktop Chrome/Edge. APK installation is done via `adb` or Android Studio.
- Dane projektu są zapisywane w `localStorage` przeglądarki. Kopię zapasową zrobisz eksportem ZIP.
  Project data is stored in the browser's `localStorage`; use ZIP export for backups.
