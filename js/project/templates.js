/*
 * project/templates.js – szablony nowych projektów oraz pliki Gradle/zasoby
 * zgodne z Android Studio (AGP 8.7, Kotlin 2.0, Gradle 8.9, compileSdk 35).
 */
(function () {
  'use strict';
  const CC = window.CC;

  const V = CC.versions = {
    agp: '8.7.3',
    kotlin: '2.0.21',
    gradle: '8.9',
    compileSdk: 35,
    targetSdk: 35,
    coreKtx: '1.15.0',
    appcompat: '1.7.0',
    material: '1.12.0',
    constraint: '2.2.0',
    activity: '1.9.3',
    junit: '4.13.2',
    androidxJunit: '1.2.1',
    espresso: '3.6.1'
  };

  const pkgPath = pkg => pkg.replace(/\./g, '/');
  const appSrc = 'app/src/main';

  function gradleFiles(p) {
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
    kotlinOptions {
        jvmTarget = "11"
    }
    buildFeatures {
        viewBinding = true
    }
}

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

  function strings(appName, extra) {
    const items = Object.entries(Object.assign({ app_name: appName }, extra || {}))
      .map(([k, v]) => `    <string name="${k}">${v}</string>`).join('\n');
    return `<resources>\n${items}\n</resources>\n`;
  }

  /* ---------- Kod szablonów ---------- */

  const LAYOUT_HEAD = `<?xml version="1.0" encoding="utf-8"?>`;
  const NS = `xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:app="http://schemas.android.com/apk/res-auto"
    xmlns:tools="http://schemas.android.com/tools"`;

  const templates = {
    empty: {
      strings: {},
      layout: p => `${LAYOUT_HEAD}
<androidx.constraintlayout.widget.ConstraintLayout ${NS}
    android:id="@+id/main"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    tools:context=".MainActivity">

    <TextView
        android:id="@+id/textView"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:text="Hello World!"
        app:layout_constraintBottom_toBottomOf="parent"
        app:layout_constraintEnd_toEndOf="parent"
        app:layout_constraintStart_toStartOf="parent"
        app:layout_constraintTop_toTopOf="parent" />

</androidx.constraintlayout.widget.ConstraintLayout>
`,
      kotlin: p => `package ${p.pkg}

import android.os.Bundle
import androidx.appcompat.app.AppCompatActivity

class MainActivity : AppCompatActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)
    }
}
`
    },

    counter: {
      strings: { hello: 'Hello CappyCoder!', click_me: 'Click me', reset: 'Reset' },
      layout: p => `${LAYOUT_HEAD}
<androidx.constraintlayout.widget.ConstraintLayout ${NS}
    android:id="@+id/main"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    tools:context=".MainActivity">

    <TextView
        android:id="@+id/textView"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:text="@string/hello"
        android:textSize="24sp"
        android:textStyle="bold"
        app:layout_constraintBottom_toTopOf="@+id/button"
        app:layout_constraintEnd_toEndOf="parent"
        app:layout_constraintStart_toStartOf="parent"
        app:layout_constraintTop_toTopOf="parent"
        app:layout_constraintVertical_chainStyle="packed" />

    <Button
        android:id="@+id/button"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:layout_marginTop="24dp"
        android:text="@string/click_me"
        app:layout_constraintBottom_toTopOf="@+id/buttonReset"
        app:layout_constraintEnd_toEndOf="parent"
        app:layout_constraintStart_toStartOf="parent"
        app:layout_constraintTop_toBottomOf="@+id/textView" />

    <Button
        android:id="@+id/buttonReset"
        style="@style/Widget.Material3.Button.OutlinedButton"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:layout_marginTop="8dp"
        android:text="@string/reset"
        app:layout_constraintBottom_toBottomOf="parent"
        app:layout_constraintEnd_toEndOf="parent"
        app:layout_constraintStart_toStartOf="parent"
        app:layout_constraintTop_toBottomOf="@+id/button" />

</androidx.constraintlayout.widget.ConstraintLayout>
`,
      kotlin: p => `package ${p.pkg}

import android.os.Bundle
import android.util.Log
import android.widget.Button
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity

class MainActivity : AppCompatActivity() {

    private var count = 0

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        val textView = findViewById<TextView>(R.id.textView)
        val button = findViewById<Button>(R.id.button)
        val buttonReset = findViewById<Button>(R.id.buttonReset)

        button.setOnClickListener {
            count++
            textView.text = "Clicked $count times"
            Log.d("MainActivity", "count = $count")
            if (count % 5 == 0) {
                Toast.makeText(this, "Great job! $count clicks", Toast.LENGTH_SHORT).show()
            }
        }

        buttonReset.setOnClickListener {
            count = 0
            textView.text = getString(R.string.hello)
        }
    }
}
`
    },

    login: {
      strings: { title: 'Sign in', email: 'E-mail', password: 'Password', login: 'Log in', remember: 'Remember me' },
      layout: p => `${LAYOUT_HEAD}
<LinearLayout ${NS}
    android:id="@+id/main"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:gravity="center_vertical"
    android:orientation="vertical"
    android:padding="24dp"
    tools:context=".MainActivity">

    <TextView
        android:id="@+id/title"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:layout_gravity="center_horizontal"
        android:layout_marginBottom="24dp"
        android:text="@string/title"
        android:textSize="28sp"
        android:textStyle="bold" />

    <EditText
        android:id="@+id/editEmail"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:hint="@string/email"
        android:inputType="textEmailAddress" />

    <EditText
        android:id="@+id/editPassword"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:layout_marginTop="8dp"
        android:hint="@string/password"
        android:inputType="textPassword" />

    <CheckBox
        android:id="@+id/checkRemember"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:layout_marginTop="8dp"
        android:text="@string/remember" />

    <Button
        android:id="@+id/buttonLogin"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:layout_marginTop="16dp"
        android:text="@string/login" />

    <ProgressBar
        android:id="@+id/progress"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:layout_gravity="center_horizontal"
        android:layout_marginTop="16dp"
        android:visibility="gone" />

</LinearLayout>
`,
      kotlin: p => `package ${p.pkg}

import android.content.Intent
import android.os.Bundle
import android.view.View
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import ${p.pkg}.databinding.ActivityMainBinding

class MainActivity : AppCompatActivity() {

    private lateinit var binding: ActivityMainBinding

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivityMainBinding.inflate(layoutInflater)
        setContentView(binding.root)

        binding.buttonLogin.setOnClickListener {
            val email = binding.editEmail.text.toString().trim()
            val password = binding.editPassword.text.toString()
            if (email.isEmpty() || password.length < 4) {
                binding.editEmail.error = "Enter e-mail and password (min. 4 chars)"
                Toast.makeText(this, "Invalid data", Toast.LENGTH_SHORT).show()
            } else {
                binding.progress.visibility = View.VISIBLE
                val intent = Intent(this, SecondActivity::class.java)
                intent.putExtra("email", email)
                startActivity(intent)
                binding.progress.visibility = View.GONE
            }
        }
    }
}
`,
      second: true
    },

    showcase: {
      strings: { header: 'All controls' },
      layout: p => `${LAYOUT_HEAD}
<ScrollView ${NS}
    android:id="@+id/main"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    tools:context=".MainActivity">

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:orientation="vertical"
        android:padding="16dp">

        <TextView
            android:id="@+id/header"
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:text="@string/header"
            android:textAppearance="@style/TextAppearance.Material3.HeadlineSmall" />

        <com.google.android.material.textfield.TextInputLayout
            android:id="@+id/inputLayout"
            style="@style/Widget.Material3.TextInputLayout.OutlinedBox"
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:layout_marginTop="12dp"
            android:hint="Name">

            <com.google.android.material.textfield.TextInputEditText
                android:id="@+id/inputName"
                android:layout_width="match_parent"
                android:layout_height="wrap_content" />
        </com.google.android.material.textfield.TextInputLayout>

        <LinearLayout
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:layout_marginTop="8dp"
            android:orientation="horizontal">

            <Button
                android:id="@+id/buttonHello"
                android:layout_width="0dp"
                android:layout_height="wrap_content"
                android:layout_weight="1"
                android:text="Say hello" />

            <ImageButton
                android:id="@+id/imageButton"
                android:layout_width="wrap_content"
                android:layout_height="wrap_content"
                android:layout_marginStart="8dp"
                android:contentDescription="Favorite"
                android:src="@android:drawable/btn_star_big_on" />
        </LinearLayout>

        <CheckBox
            android:id="@+id/checkBox"
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:checked="true"
            android:text="CheckBox" />

        <RadioGroup
            android:id="@+id/radioGroup"
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:orientation="horizontal">

            <RadioButton
                android:id="@+id/radioA"
                android:layout_width="wrap_content"
                android:layout_height="wrap_content"
                android:checked="true"
                android:text="Option A" />

            <RadioButton
                android:id="@+id/radioB"
                android:layout_width="wrap_content"
                android:layout_height="wrap_content"
                android:text="Option B" />
        </RadioGroup>

        <com.google.android.material.materialswitch.MaterialSwitch
            android:id="@+id/switchDark"
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:text="Switch" />

        <SeekBar
            android:id="@+id/seekBar"
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:layout_marginTop="8dp"
            android:max="100"
            android:progress="40" />

        <ProgressBar
            android:id="@+id/progressBar"
            style="?android:attr/progressBarStyleHorizontal"
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:layout_marginTop="8dp"
            android:progress="40" />

        <RatingBar
            android:id="@+id/ratingBar"
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:layout_marginTop="8dp"
            android:rating="3.5" />

        <com.google.android.material.chip.ChipGroup
            android:id="@+id/chipGroup"
            android:layout_width="match_parent"
            android:layout_height="wrap_content">

            <com.google.android.material.chip.Chip
                android:id="@+id/chipKotlin"
                android:layout_width="wrap_content"
                android:layout_height="wrap_content"
                android:text="Kotlin" />

            <com.google.android.material.chip.Chip
                android:id="@+id/chipAndroid"
                android:layout_width="wrap_content"
                android:layout_height="wrap_content"
                android:text="Android" />
        </com.google.android.material.chip.ChipGroup>

        <Spinner
            android:id="@+id/spinner"
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:layout_marginTop="8dp"
            android:entries="@array/planets" />

        <com.google.android.material.card.MaterialCardView
            android:id="@+id/card"
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:layout_marginTop="12dp">

            <TextView
                android:id="@+id/cardText"
                android:layout_width="match_parent"
                android:layout_height="wrap_content"
                android:padding="16dp"
                android:text="MaterialCardView with text" />
        </com.google.android.material.card.MaterialCardView>

        <CalendarView
            android:id="@+id/calendarView"
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:layout_marginTop="12dp" />

    </LinearLayout>
</ScrollView>
`,
      arrays: { planets: ['Mercury', 'Venus', 'Earth', 'Mars'] },
      kotlin: p => `package ${p.pkg}

import android.os.Bundle
import android.widget.Button
import android.widget.CheckBox
import android.widget.SeekBar
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import com.google.android.material.textfield.TextInputEditText

class MainActivity : AppCompatActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        val header = findViewById<TextView>(R.id.header)
        val input = findViewById<TextInputEditText>(R.id.inputName)
        val checkBox = findViewById<CheckBox>(R.id.checkBox)

        findViewById<Button>(R.id.buttonHello).setOnClickListener {
            val name = input.text.toString()
            if (name.isEmpty()) {
                Toast.makeText(this, "Type your name first", Toast.LENGTH_SHORT).show()
            } else {
                AlertDialog.Builder(this)
                    .setTitle("Hello")
                    .setMessage("Nice to meet you, $name!")
                    .setPositiveButton("OK", null)
                    .show()
            }
        }

        checkBox.setOnCheckedChangeListener { _, isChecked ->
            header.text = if (isChecked) "All controls" else "Checkbox is off"
        }

        findViewById<SeekBar>(R.id.seekBar).setOnSeekBarChangeListener(object : SeekBar.OnSeekBarChangeListener {
            override fun onProgressChanged(seekBar: SeekBar?, progress: Int, fromUser: Boolean) {
                header.text = "Progress: $progress"
            }
            override fun onStartTrackingTouch(seekBar: SeekBar?) {}
            override fun onStopTrackingTouch(seekBar: SeekBar?) {}
        })
    }
}
`
    }
  };

  function secondActivityFiles(p) {
    const dir = `${appSrc}/java/${pkgPath(p.pkg)}`;
    return {
      [`${dir}/SecondActivity.kt`]: `package ${p.pkg}

import android.os.Bundle
import android.widget.Button
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity

class SecondActivity : AppCompatActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_second)

        val email = intent.getStringExtra("email")
        findViewById<TextView>(R.id.welcome).text = "Welcome, $email!"
        findViewById<Button>(R.id.buttonLogout).setOnClickListener {
            finish()
        }
    }
}
`,
      [`${appSrc}/res/layout/activity_second.xml`]: `${LAYOUT_HEAD}
<LinearLayout ${NS}
    android:id="@+id/main"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:gravity="center"
    android:orientation="vertical"
    android:padding="24dp"
    tools:context=".SecondActivity">

    <TextView
        android:id="@+id/welcome"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:text="Welcome!"
        android:textSize="22sp" />

    <Button
        android:id="@+id/buttonLogout"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:layout_marginTop="16dp"
        android:text="Log out" />

</LinearLayout>
`
    };
  }

  function arraysXml(arrays) {
    const body = Object.entries(arrays).map(([k, items]) =>
      `    <string-array name="${k}">\n${items.map(i => `        <item>${i}</item>`).join('\n')}\n    </string-array>`).join('\n');
    return `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n${body}\n</resources>\n`;
  }

  CC.templates = {
    list: ['empty', 'counter', 'login', 'showcase'],
    pkgPath,
    manifest,
    gradleFiles,

    /** Tworzy obiekt projektu: {name, pkg, minSdk, files:{ścieżka:treść}} */
    create(opts) {
      const p = {
        name: opts.name || 'My Application',
        pkg: opts.pkg || 'com.example.myapplication',
        minSdk: +opts.minSdk || 24
      };
      const tpl = templates[opts.template] || templates.counter;
      const dir = `${appSrc}/java/${pkgPath(p.pkg)}`;
      const files = Object.assign({}, gradleFiles(p), resFiles(p));
      const acts = ['MainActivity'];
      if (tpl.second) acts.push('SecondActivity');
      files[`${appSrc}/AndroidManifest.xml`] = manifest(p, acts);
      files[`${dir}/MainActivity.kt`] = tpl.kotlin(p);
      files[`${appSrc}/res/layout/activity_main.xml`] = tpl.layout(p);
      files[`${appSrc}/res/values/strings.xml`] = strings(p.name, tpl.strings);
      if (tpl.arrays) files[`${appSrc}/res/values/arrays.xml`] = arraysXml(tpl.arrays);
      if (tpl.second) Object.assign(files, secondActivityFiles(p));
      return { ...p, version: 1, files };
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

    /** Pliki dodawane tylko przy eksporcie (CI, README, .gitignore). */
    exportExtras(p) {
      return {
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

      - name: Set up Gradle ${V.gradle}
        uses: gradle/actions/setup-gradle@v4
        with:
          gradle-version: '${V.gradle}'

      - name: Build debug APK
        run: gradle assembleDebug --no-daemon

      - name: Upload APK
        uses: actions/upload-artifact@v4
        with:
          name: ${p.name.replace(/[^A-Za-z0-9_-]/g, '-')}-debug-apk
          path: app/build/outputs/apk/debug/*.apk
`,
        'README.md': `# ${p.name}

Projekt utworzony w **CappyCoder - Android** / Project created with **CappyCoder - Android**.

## Android Studio
1. *File → Open…* i wskaż ten folder / open this folder.
2. Poczekaj na *Gradle Sync* (Android Studio pobierze Gradle ${V.gradle}).
3. Wybierz urządzenie lub emulator i naciśnij **Run ▶**.

## APK w GitHub Actions / APK via GitHub Actions
Wypchnij projekt do repozytorium GitHub – workflow \`.github/workflows/build-apk.yml\`
zbuduje \`app-debug.apk\` i doda go do zakładki *Actions → Artifacts*.

Instalacja na telefonie / install on a phone:
\`\`\`
adb install -r app-debug.apk
\`\`\`

Pakiet / package: \`${p.pkg}\` · minSdk ${p.minSdk} · targetSdk ${V.targetSdk} · Kotlin ${V.kotlin} · AGP ${V.agp}
`
      };
    }
  };
})();
