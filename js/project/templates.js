/*
 * project/templates.js – szablony nowych projektów oraz pliki Gradle/zasoby
 * zgodne z Android Studio (domyślnie jak pusty projekt z Android Studio: AGP 8.10.1, Gradle 8.11.1,
 * Kotlin 2.0.21, compileSdk 35, Java 11).
 */
(function () {
  'use strict';
  const CC = window.CC;

  /*
   * Profile zgodności – wybierane przy eksporcie (Android Studio sprawdza wersję wtyczki AGP):
   *  studio – domyślny: te same wersje narzędzi co nowy pusty projekt w Android Studio Meerkat
   *           (AGP 8.10.1, Gradle 8.11.1) – Gradle i AGP są już w pamięci podręcznej Android Studio,
   *  custom – wersje odczytane z pustego projektu z Twojego Android Studio („Dopasuj do mojego Android Studio”),
   *  modern – Android Studio Ladybug 2024.2 i nowsze,
   *  newest – Android Studio Narwhal 2025.1 i nowsze (API 36, Kotlin 2.2, Gradle 8.14),
   *  legacy – Android Studio Hedgehog 2023.1 – Koala 2024.1 (AGP 8.2; Gradle 8.5, bo starszy nie działa z JDK 21).
   */
  const PROFILES = CC.profiles = {
    studio: { id: 'studio', agp: '8.10.1', kotlin: '2.0.21', gradle: '8.11.1', compileSdk: 35, targetSdk: 35, coreKtx: '1.15.0', appcompat: '1.7.0', material: '1.12.0', constraint: '2.2.0', activity: '1.9.3', junit: '4.13.2', androidxJunit: '1.2.1', espresso: '3.6.1', kotlinDsl: 'options', jvm: '11', studio: 'Meerkat 2024.3.2+ / 2025' },
    legacy: { id: 'legacy', agp: '8.2.2', kotlin: '1.9.22', gradle: '8.5', compileSdk: 34, targetSdk: 34, coreKtx: '1.12.0', appcompat: '1.6.1', material: '1.11.0', constraint: '2.1.4', activity: '1.8.2', junit: '4.13.2', androidxJunit: '1.1.5', espresso: '3.5.1', kotlinDsl: 'options', studio: 'Hedgehog 2023.1 – Koala 2024.1' },
    modern: { id: 'modern', agp: '8.7.3', kotlin: '2.0.21', gradle: '8.9', compileSdk: 35, targetSdk: 35, coreKtx: '1.15.0', appcompat: '1.7.0', material: '1.12.0', constraint: '2.2.0', activity: '1.9.3', junit: '4.13.2', androidxJunit: '1.2.1', espresso: '3.6.1', kotlinDsl: 'options', studio: 'Ladybug 2024.2+' },
    newest: { id: 'newest', agp: '8.13.0', kotlin: '2.2.20', gradle: '8.14.3', compileSdk: 36, targetSdk: 36, coreKtx: '1.16.0', appcompat: '1.7.0', material: '1.12.0', constraint: '2.2.1', activity: '1.10.1', junit: '4.13.2', androidxJunit: '1.2.1', espresso: '3.6.1', kotlinDsl: 'compilerOptions', studio: 'Narwhal 2025.1+' }
  };
  // profil „Mój Android Studio” zapisany po wczytaniu pustego projektu z pracowni
  try { const c = JSON.parse(localStorage.getItem('cc.profile.custom') || 'null'); if (c && c.agp) PROFILES.custom = Object.assign({}, c, { id: 'custom' }); } catch (e) { /* */ }
  const V = CC.versions = PROFILES.studio;
  /** Domyślny profil eksportu: ostatnio użyty, „Mój Android Studio” albo „studio”. */
  CC.defaultProfile = () => {
    const last = (() => { try { return JSON.parse(localStorage.getItem('cc.export.profile') || 'null'); } catch (e) { return null; } })();
    return (last && PROFILES[last]) ? last : (PROFILES.custom ? 'custom' : 'studio');
  };

  const pkgPath = pkg => pkg.replace(/\./g, '/');
  const appSrc = 'app/src/main';

  function gradleFiles(p, V) {
    V = V || PROFILES.studio;
    return {
      'settings.gradle.kts':
`pluginManagement {
    repositories {
        google {
            content {
                includeGroupByRegex("com\\\\.android.*")
                includeGroupByRegex("com\\\\.google.*")
                includeGroupByRegex("androidx.*")
            }
        }
        mavenCentral()
        gradlePluginPortal()
    }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}

rootProject.name = "${p.name}"
include(":app")
`,
      'build.gradle.kts':
`// Top-level build file where you can add configuration options common to all sub-projects/modules.
plugins {
    alias(libs.plugins.android.application) apply false
    alias(libs.plugins.kotlin.android) apply false
}
`,
      'gradle.properties':
`org.gradle.jvmargs=-Xmx2048m -Dfile.encoding=UTF-8
android.useAndroidX=true
kotlin.code.style=official
android.nonTransitiveRClass=true
`,
      'gradle/libs.versions.toml':
`[versions]
agp = "${V.agp}"
kotlin = "${V.kotlin}"
coreKtx = "${V.coreKtx}"
junit = "${V.junit}"
junitVersion = "${V.androidxJunit}"
espressoCore = "${V.espresso}"
appcompat = "${V.appcompat}"
material = "${V.material}"
activity = "${V.activity}"
constraintlayout = "${V.constraint}"

[libraries]
androidx-core-ktx = { group = "androidx.core", name = "core-ktx", version.ref = "coreKtx" }
junit = { group = "junit", name = "junit", version.ref = "junit" }
androidx-junit = { group = "androidx.test.ext", name = "junit", version.ref = "junitVersion" }
androidx-espresso-core = { group = "androidx.test.espresso", name = "espresso-core", version.ref = "espressoCore" }
androidx-appcompat = { group = "androidx.appcompat", name = "appcompat", version.ref = "appcompat" }
material = { group = "com.google.android.material", name = "material", version.ref = "material" }
androidx-activity = { group = "androidx.activity", name = "activity-ktx", version.ref = "activity" }
androidx-constraintlayout = { group = "androidx.constraintlayout", name = "constraintlayout", version.ref = "constraintlayout" }

[plugins]
android-application = { id = "com.android.application", version.ref = "agp" }
kotlin-android = { id = "org.jetbrains.kotlin.android", version.ref = "kotlin" }
`,
      'gradle/wrapper/gradle-wrapper.properties':
`distributionBase=GRADLE_USER_HOME
distributionPath=wrapper/dists
distributionUrl=https\\://services.gradle.org/distributions/gradle-${V.gradle}-bin.zip
networkTimeout=10000
validateDistributionUrl=true
zipStoreBase=GRADLE_USER_HOME
zipStorePath=wrapper/dists
`,
      'app/build.gradle.kts':
`plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.android)
}

android {
    namespace = "${p.pkg}"
    compileSdk = ${V.compileSdk}

    defaultConfig {
        applicationId = "${p.pkg}"
        minSdk = ${p.minSdk}
        targetSdk = ${V.targetSdk}
        versionCode = 1
        versionName = "1.0"

        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_11
        targetCompatibility = JavaVersion.VERSION_11
    }
    ${kotlinJvm(V)}
    buildFeatures {
        viewBinding = true
    }
}
${kotlinJvmOutside(V)}
dependencies {
    implementation(libs.androidx.core.ktx)
    implementation(libs.androidx.appcompat)
    implementation(libs.material)
    implementation(libs.androidx.activity)
    implementation(libs.androidx.constraintlayout)
    testImplementation(libs.junit)
    androidTestImplementation(libs.androidx.junit)
    androidTestImplementation(libs.androidx.espresso.core)
}
`,
      'app/proguard-rules.pro':
`# Add project specific ProGuard rules here.
# See http://developer.android.com/guide/developing/tools/proguard.html
`
    };
  }

  function kotlinJvm(V) {
    return V.kotlinDsl === 'options' ? `kotlinOptions {
        jvmTarget = "11"
    }` : '';
  }
  function kotlinJvmOutside(V) {
    return V.kotlinDsl === 'options' ? '' : `
kotlin {
    compilerOptions {
        jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_11)
    }
}
`;
  }

  function resFiles(p) {
    const themeName = 'Theme.' + p.name.replace(/[^A-Za-z0-9]/g, '');
    return {
      [`${appSrc}/res/values/colors.xml`]:
`<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="black">#FF000000</color>
    <color name="white">#FFFFFFFF</color>
    <color name="purple_500">#FF6750A4</color>
    <color name="teal_200">#FF03DAC5</color>
    <color name="android_green">#FF3DDC84</color>
</resources>
`,
      [`${appSrc}/res/values/themes.xml`]:
`<resources xmlns:tools="http://schemas.android.com/tools">
    <!-- Base application theme. -->
    <style name="Base.${themeName}" parent="Theme.Material3.DayNight">
        <!-- Customize your light theme here. -->
        <!-- <item name="colorPrimary">@color/my_light_primary</item> -->
    </style>

    <style name="${themeName}" parent="Base.${themeName}" />
</resources>
`,
      [`${appSrc}/res/values-night/themes.xml`]:
`<resources xmlns:tools="http://schemas.android.com/tools">
    <!-- Base application theme. -->
    <style name="Base.${themeName}" parent="Theme.Material3.DayNight">
        <!-- Customize your dark theme here. -->
        <!-- <item name="colorPrimary">@color/my_dark_primary</item> -->
    </style>
</resources>
`,
      [`${appSrc}/res/drawable/ic_launcher_background.xml`]:
`<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">
    <path
        android:fillColor="#0B0B0B"
        android:pathData="M0,0h108v108h-108z" />
</vector>
`,
      [`${appSrc}/res/drawable/ic_launcher_foreground.xml`]:
`<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">
    <path
        android:fillColor="#3DDC84"
        android:pathData="M34,62a20,20 0,0 1,40 0z" />
    <path
        android:strokeColor="#3DDC84"
        android:strokeWidth="2.5"
        android:strokeLineCap="round"
        android:pathData="M42,45L37,37M66,45L71,37" />
    <path
        android:fillColor="#0B0B0B"
        android:pathData="M45,54m-2.5,0a2.5,2.5 0,1 1,5 0a2.5,2.5 0,1 1,-5 0" />
    <path
        android:fillColor="#0B0B0B"
        android:pathData="M63,54m-2.5,0a2.5,2.5 0,1 1,5 0a2.5,2.5 0,1 1,-5 0" />
</vector>
`,
      // Rezerwa dla API < 26 (minSdk 21–25): warstwy tła i pierwszego planu
      [`${appSrc}/res/mipmap-anydpi/ic_launcher.xml`]:
`<?xml version="1.0" encoding="utf-8"?>
<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
    <item android:drawable="@drawable/ic_launcher_background" />
    <item android:drawable="@drawable/ic_launcher_foreground" />
</layer-list>
`,
      [`${appSrc}/res/mipmap-anydpi/ic_launcher_round.xml`]:
`<?xml version="1.0" encoding="utf-8"?>
<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
    <item android:drawable="@drawable/ic_launcher_background" />
    <item android:drawable="@drawable/ic_launcher_foreground" />
</layer-list>
`,
      [`${appSrc}/res/mipmap-anydpi-v26/ic_launcher.xml`]:
`<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@drawable/ic_launcher_background" />
    <foreground android:drawable="@drawable/ic_launcher_foreground" />
    <monochrome android:drawable="@drawable/ic_launcher_foreground" />
</adaptive-icon>
`,
      [`${appSrc}/res/mipmap-anydpi-v26/ic_launcher_round.xml`]:
`<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@drawable/ic_launcher_background" />
    <foreground android:drawable="@drawable/ic_launcher_foreground" />
    <monochrome android:drawable="@drawable/ic_launcher_foreground" />
</adaptive-icon>
`
    };
  }

  function manifest(p, activities) {
    const themeName = 'Theme.' + p.name.replace(/[^A-Za-z0-9]/g, '');
    const acts = activities.map((a, i) => i === 0
      ? `        <activity
            android:name=".${a}"
            android:exported="true">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />

                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>`
      : `        <activity
            android:name=".${a}"
            android:exported="false" />`).join('\n');
    return `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:tools="http://schemas.android.com/tools">

    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.VIBRATE" />

    <application
        android:allowBackup="true"
        android:icon="@mipmap/ic_launcher"
        android:label="@string/app_name"
        android:roundIcon="@mipmap/ic_launcher_round"
        android:supportsRtl="true"
        android:theme="@style/${themeName}"
        tools:targetApi="31">
${acts}
    </application>

</manifest>
`;
  }

  const LAYOUT_HEAD = `<?xml version="1.0" encoding="utf-8"?>`;
  const NS = `xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:app="http://schemas.android.com/apk/res-auto"
    xmlns:tools="http://schemas.android.com/tools"`;

  function esc(v) { return String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/'/g, "\\'"); }

  function stringsXml(appName, extra, idx) {
    const items = Object.entries(Object.assign({ app_name: [appName, appName] }, extra || {}))
      .map(([k, v]) => `    <string name="${k}">${esc(Array.isArray(v) ? v[idx] : v)}</string>`).join('\n');
    return `<resources>\n${items}\n</resources>\n`;
  }

  function arraysXml(arrays, idx) {
    const body = Object.entries(arrays).map(([k, langs]) =>
      `    <string-array name="${k}">\n${langs[idx].map(i => `        <item>${esc(i)}</item>`).join('\n')}\n    </string-array>`).join('\n');
    return `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n${body}\n</resources>\n`;
  }

  /** Testy jak w szablonie Android Studio (src/test i src/androidTest). */
  function testFiles(p) {
    const dir = pkgPath(p.pkg);
    return {
      [`app/src/test/java/${dir}/ExampleUnitTest.kt`]: `package ${p.pkg}

import org.junit.Test

import org.junit.Assert.*

/**
 * Example local unit test, which will execute on the development machine (host).
 *
 * See [testing documentation](http://d.android.com/tools/testing).
 */
class ExampleUnitTest {
    @Test
    fun addition_isCorrect() {
        assertEquals(4, 2 + 2)
    }
}
`,
      [`app/src/androidTest/java/${dir}/ExampleInstrumentedTest.kt`]: `package ${p.pkg}

import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.ext.junit.runners.AndroidJUnit4

import org.junit.Test
import org.junit.runner.RunWith

import org.junit.Assert.*

/**
 * Instrumented test, which will execute on an Android device.
 *
 * See [testing documentation](http://d.android.com/tools/testing).
 */
@RunWith(AndroidJUnit4::class)
class ExampleInstrumentedTest {
    @Test
    fun useAppContext() {
        // Context of the app under test.
        val appContext = InstrumentationRegistry.getInstrumentation().targetContext
        assertEquals("${p.pkg}", appContext.packageName)
    }
}
`
    };
  }

  /** Zmienia wersje w istniejących plikach projektu na wybrany profil (zachowuje zmiany ucznia). */
  function applyProfile(files, prof) {
    const out = Object.assign({}, files);
    const toml = out['gradle/libs.versions.toml'];
    if (toml) {
      const map = { agp: prof.agp, kotlin: prof.kotlin, coreKtx: prof.coreKtx, appcompat: prof.appcompat, material: prof.material, activity: prof.activity, constraintlayout: prof.constraint, junit: prof.junit, junitVersion: prof.androidxJunit, espressoCore: prof.espresso };
      out['gradle/libs.versions.toml'] = toml.replace(/^(\w+)\s*=\s*"[^"]*"/gm, (m, k) => (k in map ? `${k} = "${map[k]}"` : m));
    }
    const wp = 'gradle/wrapper/gradle-wrapper.properties';
    if (out[wp]) out[wp] = out[wp].replace(/gradle-[\d.]+-(bin|all)\.zip/, `gradle-${prof.gradle}-bin.zip`);
    const ab = out['app/build.gradle.kts'];
    if (ab) {
      let t = ab.replace(/compileSdk\s*=\s*\d+/, `compileSdk = ${prof.compileSdk}`).replace(/targetSdk\s*=\s*\d+/, `targetSdk = ${prof.targetSdk}`);
      // kotlinOptions ↔ kotlin { compilerOptions } (Kotlin 2.2 nie akceptuje już kotlinOptions)
      t = t.replace(/\n?\s*kotlinOptions\s*\{[^}]*\}\n?/, '\n').replace(/\n?kotlin\s*\{\s*compilerOptions\s*\{[^}]*\}\s*\}\n?/, '\n');
      const jvm = prof.jvm || '11';
      t = t.replace(/JavaVersion\.VERSION_\d+/g, `JavaVersion.VERSION_${jvm}`);
      if (prof.kotlinDsl === 'options') t = t.replace(/(\n\s*buildFeatures\s*\{)/, `\n    kotlinOptions {\n        jvmTarget = "${jvm}"\n    }$1`);
      else t = t.replace(/\s*$/, '\n') + kotlinJvmOutside(prof).replace(/^\n/, '');
      out['app/build.gradle.kts'] = t.replace(/\n{3,}/g, '\n\n');
    }
    return out;
  }

  function b64ToBytes(b64) {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  CC.templates = {
    get list() { return CC.templateOrder; },
    pkgPath,
    manifest,
    gradleFiles,
    applyProfile,
    testFiles,

    /**
     * Tworzy obiekt projektu: {name, pkg, minSdk, files:{ścieżka:treść}}
     * opts.lang: 'en' | 'pl' | 'both' – język tekstów aplikacji (both = domyślnie EN + values-pl)
     */
    create(opts) {
      const p = {
        name: opts.name || 'My Application',
        pkg: opts.pkg || 'com.example.myapplication',
        minSdk: +opts.minSdk || 24,
        lang: opts.lang || (CC.i18n && CC.i18n.lang === 'pl' ? 'pl' : 'en')
      };
      const tpl = CC.templateSources[opts.template] || CC.templateSources.counter;
      const commentLang = p.lang === 'en' ? 'en' : 'pl';
      const dir = `${appSrc}/java/${pkgPath(p.pkg)}`;
      const files = Object.assign({}, gradleFiles(p, PROFILES.studio), resFiles(p), testFiles(p));
      const acts = tpl.activities || ['MainActivity'];
      files[`${appSrc}/AndroidManifest.xml`] = manifest(p, acts);
      files[`${dir}/MainActivity.kt`] = tpl.kotlin(p, commentLang);
      files[`${appSrc}/res/layout/activity_main.xml`] = tpl.layout(p, commentLang);
      const mainIdx = p.lang === 'pl' ? 1 : 0;
      files[`${appSrc}/res/values/strings.xml`] = stringsXml(p.name, tpl.strings, mainIdx);
      if (tpl.arrays) files[`${appSrc}/res/values/arrays.xml`] = arraysXml(tpl.arrays, mainIdx);
      if (p.lang === 'both') {
        files[`${appSrc}/res/values-pl/strings.xml`] = stringsXml(p.name, tpl.strings, 1);
        if (tpl.arrays) files[`${appSrc}/res/values-pl/arrays.xml`] = arraysXml(tpl.arrays, 1);
      }
      if (tpl.extraFiles) Object.assign(files, tpl.extraFiles(p, commentLang, dir, appSrc));
      return { ...p, version: 2, profile: CC.defaultProfile(), files };
    },

    /** Pliki nowej aktywności (Empty Views Activity). */
    newActivity(p, name, layoutName) {
      const dir = `${appSrc}/java/${pkgPath(p.pkg)}`;
      return {
        [`${dir}/${name}.kt`]: `package ${p.pkg}

import android.os.Bundle
import androidx.appcompat.app.AppCompatActivity

class ${name} : AppCompatActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.${layoutName})
    }
}
`,
        [`${appSrc}/res/layout/${layoutName}.xml`]: `${LAYOUT_HEAD}
<androidx.constraintlayout.widget.ConstraintLayout ${NS}
    android:id="@+id/main"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    tools:context=".${name}">

</androidx.constraintlayout.widget.ConstraintLayout>
`
      };
    },

    /** Pliki dodawane przy eksporcie: Gradle Wrapper, CI, README, .gitignore. */
    exportExtras(p, prof) {
      const V = prof || PROFILES.studio;
      const W = CC.gradleWrapper;
      const repo = p.name.replace(/[^A-Za-z0-9_-]/g, '-');
      return {
        'gradlew': W.gradlew,
        'gradlew.bat': W.gradlewBat,
        'gradle/wrapper/gradle-wrapper.jar': b64ToBytes(W.jarBase64),
        '.gitignore': `*.iml
.gradle
/local.properties
/.idea
.DS_Store
/build
/captures
.externalNativeBuild
.cxx
local.properties
app/build
`,
        '.github/workflows/build-apk.yml': `# Buduje plik APK (debug) przy każdym pushu i udostępnia go jako artefakt.
# Builds a debug APK on every push and uploads it as an artifact.
name: Build APK

on:
  push:
  workflow_dispatch:

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Set up JDK 17
        uses: actions/setup-java@v4
        with:
          distribution: temurin
          java-version: '17'

      - name: Set up Gradle
        uses: gradle/actions/setup-gradle@v4

      - name: Build debug APK
        run: |
          chmod +x ./gradlew
          ./gradlew assembleDebug --no-daemon

      - name: Upload APK
        uses: actions/upload-artifact@v4
        with:
          name: ${repo}-debug-apk
          path: app/build/outputs/apk/debug/*.apk
`,
        'README.md': `# ${p.name}

Projekt utworzony w **CappyCoder Android** / Project created with **CappyCoder Android**.

Profil zgodności / compatibility profile: **Android Studio ${V.studio}**
(AGP ${V.agp} · Gradle ${V.gradle} · Kotlin ${V.kotlin} · compileSdk ${V.compileSdk})

## Android Studio
1. Rozpakuj ZIP (*Wyodrębnij wszystkie*). *File → Open…* i wskaż folder **${repo}** – ten, w którym jest \`settings.gradle.kts\` (nie folder nadrzędny!).
   Unzip, then *File → Open…* and select the folder that contains \`settings.gradle.kts\`.
2. Poczekaj na *Gradle Sync* (pierwszy raz pobiera Gradle ${V.gradle} i biblioteki – potrzebny internet).
3. Wybierz urządzenie lub emulator i naciśnij **Run ▶**.

### Gdy coś nie działa / Troubleshooting
| Komunikat / message | Rozwiązanie / fix |
|---|---|
| *Could not install Gradle distribution* / *Connection timed out* / *Could not resolve com.android.tools.build:gradle* | Brak internetu lub blokada w sieci szkolnej. W CappyCoder: Eksport → **Dopasuj do mojego Android Studio** (wczytaj pusty projekt utworzony w Android Studio) – projekt użyje Gradle i AGP, które Android Studio już ma. / No internet or blocked network – use “Match my Android Studio” on export. |
| *incompatible version … of the Android Gradle plugin* / *requires Android Studio …* | Twoje Android Studio jest starsze – wyeksportuj ponownie z profilem „Dopasuj do mojego Android Studio” albo „Starsze Android Studio”. / Re-export matched to your Android Studio. |
| *Dependency … requires … compileSdk 36* | Wyeksportuj ponownie z profilem pasującym do Twojego SDK albo zainstaluj Android API 36 (*SDK Manager*). |
| *Project … is not a Gradle project* / brak przycisku Run | Otwarto zły folder – wskaż folder z \`settings.gradle.kts\` (po rozpakowaniu ZIP często jest folder w folderze). |
| *Unsupported class file major version* / *Incompatible Gradle JVM* | *Settings → Build Tools → Gradle → Gradle JDK* = **jbr-21** (lub 17). |
| *SDK location not found* | Android Studio utworzy \`local.properties\` po otwarciu projektu; wybierz SDK w *SDK Manager*. |
| *Failed to find target with hash string 'android-${V.compileSdk}'* | *Tools → SDK Manager* → zainstaluj Android API ${V.compileSdk} (lub kliknij link w komunikacie). |

## Wiersz poleceń / command line
\`\`\`
./gradlew assembleDebug        # Windows: gradlew.bat assembleDebug
adb install -r app/build/outputs/apk/debug/app-debug.apk
\`\`\`

## APK w GitHub Actions / APK via GitHub Actions
Wypchnij projekt do repozytorium GitHub – workflow \`.github/workflows/build-apk.yml\`
zbuduje \`app-debug.apk\` i doda go do zakładki *Actions → Artifacts*.

Pakiet / package: \`${p.pkg}\` · minSdk ${p.minSdk} · targetSdk ${V.targetSdk}
`
      };
    }
  };
})();
