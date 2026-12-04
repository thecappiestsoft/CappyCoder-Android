/*
 * project/templateSources.js – treść szablonów aplikacji (layouty XML i kod Kotlin).
 * Teksty są w zasobach strings.xml w dwóch językach: [angielski, polski].
 * Komentarze w kodzie są dla uczniów – w języku wybranym dla projektu.
 */
(function () {
  'use strict';
  const CC = window.CC;

  const HEAD = '<?xml version="1.0" encoding="utf-8"?>';
  const NS = `xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:app="http://schemas.android.com/apk/res-auto"
    xmlns:tools="http://schemas.android.com/tools"`;

  /** Wspólne komentarze wyjaśniające onCreate / Bundle / super.onCreate. */
  function lifecycleComments(L) {
    return L === 'pl' ? {
      onCreate: `    // onCreate() wywołuje Android raz – gdy tworzy ten ekran (aktywność).
    // savedInstanceState: Bundle? to zapisany stan ekranu (np. po obrocie telefonu).
    // Znak "?" oznacza, że może być null – przy pierwszym uruchomieniu zawsze jest null.`,
      superCall: `        // Wymagane! Klasa bazowa AppCompatActivity przygotowuje okno i odtwarza stan.
        // Bez tej linii aplikacja ulegnie awarii (SuperNotCalledException).`,
      layout: `        // Wczytaj wygląd ekranu z pliku res/layout/activity_main.xml`
    } : {
      onCreate: `    // onCreate() is called once by Android – when it creates this screen (activity).
    // savedInstanceState: Bundle? holds the saved screen state (e.g. after a rotation).
    // The "?" means it can be null – on the very first start it is always null.`,
      superCall: `        // Required! The AppCompatActivity base class prepares the window and restores state.
        // Without this line the app crashes (SuperNotCalledException).`,
      layout: `        // Load the screen layout from res/layout/activity_main.xml`
    };
  }

  const T = {};

  /* ======================= Empty Views Activity ======================= */
  T.empty = {
    strings: { hello_world: ['Hello World!', 'Witaj, świecie!'] },
    layout: () => `${HEAD}
<androidx.constraintlayout.widget.ConstraintLayout ${NS}
    android:id="@+id/main"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    tools:context=".MainActivity">

    <TextView
        android:id="@+id/textView"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:text="@string/hello_world"
        app:layout_constraintBottom_toBottomOf="parent"
        app:layout_constraintEnd_toEndOf="parent"
        app:layout_constraintStart_toStartOf="parent"
        app:layout_constraintTop_toTopOf="parent" />

</androidx.constraintlayout.widget.ConstraintLayout>
`,
    kotlin: (p, L) => {
      const c = lifecycleComments(L);
      return `package ${p.pkg}

import android.os.Bundle
import androidx.appcompat.app.AppCompatActivity

class MainActivity : AppCompatActivity() {

${c.onCreate}
    override fun onCreate(savedInstanceState: Bundle?) {
${c.superCall}
        super.onCreate(savedInstanceState)
${c.layout}
        setContentView(R.layout.activity_main)
    }
}
`;
    }
  };

  /* ======================= Licznik kliknięć ======================= */
  T.counter = {
    strings: {
      hello: ['Hello CappyCoder!', 'Cześć, CappyCoder!'],
      click_me: ['Click me', 'Kliknij mnie'],
      reset: ['Reset', 'Wyzeruj'],
      clicked: ['Clicked %1$d times', 'Kliknięto %1$d razy'],
      great_job: ['Great job! %1$d clicks', 'Brawo! %1$d kliknięć']
    },
    layout: () => `${HEAD}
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
    kotlin: (p, L) => {
      const c = lifecycleComments(L);
      const pl = L === 'pl';
      return `package ${p.pkg}

import android.os.Bundle
import android.util.Log
import android.widget.Button
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity

class MainActivity : AppCompatActivity() {

    ${pl ? '// Licznik jest polem klasy, więc pamięta wartość między kliknięciami' : '// The counter is a class field, so it keeps its value between clicks'}
    private var count = 0

${c.onCreate}
    override fun onCreate(savedInstanceState: Bundle?) {
${c.superCall}
        super.onCreate(savedInstanceState)
${c.layout}
        setContentView(R.layout.activity_main)

        ${pl ? '// Znajdź widoki po ich id z pliku layoutu' : '// Find the views by their ids from the layout file'}
        val textView = findViewById<TextView>(R.id.textView)
        val button = findViewById<Button>(R.id.button)
        val buttonReset = findViewById<Button>(R.id.buttonReset)

        button.setOnClickListener {
            count++
            textView.text = getString(R.string.clicked, count)
            Log.d("MainActivity", "count = $count")
            if (count % 5 == 0) {
                Toast.makeText(this, getString(R.string.great_job, count), Toast.LENGTH_SHORT).show()
            }
        }

        buttonReset.setOnClickListener {
            count = 0
            textView.text = getString(R.string.hello)
        }
    }
}
`;
    }
  };

  /* ======================= Gra „Clicker” ======================= */
  T.clicker = {
    strings: {
      score: ['%1$d points', '%1$d pkt'],
      per_click: ['+%1$d per click · auto %2$d/s', '+%1$d za klik · auto %2$d/s'],
      tap: ['TAP!', 'KLIKAJ!'],
      upgrade: ['Upgrade +1 per click (%1$d pts)', 'Ulepszenie +1 za klik (%1$d pkt)'],
      auto: ['Auto-clicker (%1$d pts)', 'Auto-klikacz (%1$d pkt)'],
      best: ['Best: %1$d', 'Rekord: %1$d'],
      reset_game: ['New game', 'Nowa gra'],
      not_enough: ['Not enough points!', 'Za mało punktów!'],
      milestone: ['🎉 Milestone: %1$d points!', '🎉 Kamień milowy: %1$d pkt!'],
      milestone_hint: ['Next milestone: %1$d', 'Następny cel: %1$d'],
      all_done: ['🏆 Legend! All milestones reached', '🏆 Legenda! Wszystkie cele zdobyte']
    },
    layout: () => `${HEAD}
<LinearLayout ${NS}
    android:id="@+id/main"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:gravity="center"
    android:orientation="vertical"
    android:padding="24dp"
    tools:context=".MainActivity">

    <TextView
        android:id="@+id/scoreText"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:text="0"
        android:textSize="44sp"
        android:textStyle="bold" />

    <TextView
        android:id="@+id/perClickText"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:layout_marginTop="4dp"
        android:textSize="14sp" />

    <TextView
        android:id="@+id/milestoneText"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:layout_marginTop="16dp"
        android:gravity="center"
        android:textSize="18sp" />

    <Button
        android:id="@+id/clickButton"
        android:layout_width="200dp"
        android:layout_height="96dp"
        android:layout_marginTop="24dp"
        android:text="@string/tap"
        android:textSize="28sp"
        app:cornerRadius="48dp" />

    <Button
        android:id="@+id/upgradeButton"
        style="@style/Widget.Material3.Button.TonalButton"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:layout_marginTop="24dp" />

    <Button
        android:id="@+id/autoButton"
        style="@style/Widget.Material3.Button.TonalButton"
        android:layout_width="match_parent"
        android:layout_height="wrap_content" />

    <TextView
        android:id="@+id/bestText"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:layout_marginTop="16dp" />

    <Button
        android:id="@+id/resetButton"
        style="@style/Widget.Material3.Button.TextButton"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:text="@string/reset_game" />

</LinearLayout>
`,
    kotlin: (p, L) => {
      const c = lifecycleComments(L);
      const pl = L === 'pl';
      return `package ${p.pkg}

import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.widget.Button
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity

class MainActivity : AppCompatActivity() {

    ${pl ? '// Stan gry' : '// Game state'}
    private var score = 0
    private var perClick = 1
    private var upgradeCost = 50
    private var autoClickers = 0
    private var autoCost = 100
    private var best = 0

    ${pl ? '// Kamienie milowe – za każdy pokazujemy inny komunikat' : '// Milestones – each one shows a different message'}
    private val milestones = listOf(25, 50, 100, 250, 500, 1000, 2500)

    private lateinit var scoreText: TextView
    private lateinit var perClickText: TextView
    private lateinit var milestoneText: TextView
    private lateinit var bestText: TextView
    private lateinit var clickButton: Button
    private lateinit var upgradeButton: Button
    private lateinit var autoButton: Button

    ${pl ? '// Handler uruchamia kod co sekundę (auto-klikacze)' : '// Handler runs code every second (auto-clickers)'}
    private val handler = Handler(Looper.getMainLooper())
    private val autoTick = object : Runnable {
        override fun run() {
            if (autoClickers > 0) addPoints(autoClickers)
            handler.postDelayed(this, 1000)
        }
    }

${c.onCreate}
    override fun onCreate(savedInstanceState: Bundle?) {
${c.superCall}
        super.onCreate(savedInstanceState)
${c.layout}
        setContentView(R.layout.activity_main)

        scoreText = findViewById(R.id.scoreText)
        perClickText = findViewById(R.id.perClickText)
        milestoneText = findViewById(R.id.milestoneText)
        bestText = findViewById(R.id.bestText)
        clickButton = findViewById(R.id.clickButton)
        upgradeButton = findViewById(R.id.upgradeButton)
        autoButton = findViewById(R.id.autoButton)

        ${pl ? '// Rekord zapisany w SharedPreferences przetrwa zamknięcie aplikacji' : '// The high score is kept in SharedPreferences, so it survives closing the app'}
        best = getSharedPreferences("clicker", MODE_PRIVATE).getInt("best", 0)

        clickButton.setOnClickListener {
            addPoints(perClick)
            ${pl ? '// Krótka animacja "wciśnięcia"' : '// Short "press" animation'}
            clickButton.animate().scaleX(1.1f).scaleY(1.1f).setDuration(60).withEndAction {
                clickButton.animate().scaleX(1f).scaleY(1f).setDuration(60).start()
            }.start()
        }

        upgradeButton.setOnClickListener {
            if (score >= upgradeCost) {
                score -= upgradeCost
                perClick++
                upgradeCost *= 2
                updateUi()
            } else {
                Toast.makeText(this, R.string.not_enough, Toast.LENGTH_SHORT).show()
            }
        }

        autoButton.setOnClickListener {
            if (score >= autoCost) {
                score -= autoCost
                autoClickers++
                autoCost = autoCost * 3 / 2
                updateUi()
            } else {
                Toast.makeText(this, R.string.not_enough, Toast.LENGTH_SHORT).show()
            }
        }

        findViewById<Button>(R.id.resetButton).setOnClickListener {
            score = 0
            perClick = 1
            upgradeCost = 50
            autoClickers = 0
            autoCost = 100
            milestoneText.text = ""
            updateUi()
        }

        updateUi()
        handler.postDelayed(autoTick, 1000)
    }

    private fun addPoints(points: Int) {
        val before = score
        score += points
        for (m in milestones) {
            if (before < m && score >= m) celebrate(m)
        }
        if (score > best) {
            best = score
            getSharedPreferences("clicker", MODE_PRIVATE).edit().putInt("best", best).apply()
        }
        updateUi()
    }

    private fun celebrate(milestone: Int) {
        milestoneText.text = getString(R.string.milestone, milestone)
        milestoneText.alpha = 0f
        milestoneText.scaleX = 0.5f
        milestoneText.scaleY = 0.5f
        milestoneText.animate().alpha(1f).scaleX(1f).scaleY(1f).setDuration(400).start()
    }

    private fun updateUi() {
        scoreText.text = getString(R.string.score, score)
        perClickText.text = getString(R.string.per_click, perClick, autoClickers)
        upgradeButton.text = getString(R.string.upgrade, upgradeCost)
        autoButton.text = getString(R.string.auto, autoCost)
        bestText.text = getString(R.string.best, best)
        upgradeButton.isEnabled = score >= upgradeCost
        autoButton.isEnabled = score >= autoCost
        val next = milestones.firstOrNull { it > score }
        if (milestoneText.text.isEmpty()) {
            milestoneText.text = if (next != null) getString(R.string.milestone_hint, next) else getString(R.string.all_done)
        }
    }

    override fun onDestroy() {
        handler.removeCallbacks(autoTick)
        super.onDestroy()
    }
}
`;
    }
  };

  /* ======================= Kalkulator ======================= */
  const calcRow = (btns) => `    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="0dp"
        android:layout_weight="1"
        android:orientation="horizontal">
${btns.map(([id, label, style]) => `
        <Button
            android:id="@+id/${id}"${style ? `\n            style="@style/Widget.Material3.Button.${style}"` : ''}
            android:layout_width="0dp"
            android:layout_height="match_parent"
            android:layout_margin="4dp"
            android:layout_weight="1"
            android:text="${label}"
            android:textSize="22sp" />`).join('\n')}
    </LinearLayout>`;

  T.calculator = {
    strings: { clear: ['C', 'C'], error: ['Error', 'Błąd'] },
    layout: () => `${HEAD}
<LinearLayout ${NS}
    android:id="@+id/main"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:orientation="vertical"
    android:padding="12dp"
    tools:context=".MainActivity">

    <TextView
        android:id="@+id/expression"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:gravity="end"
        android:textSize="20sp" />

    <TextView
        android:id="@+id/display"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:layout_marginBottom="12dp"
        android:gravity="end"
        android:maxLines="1"
        android:text="0"
        android:textSize="48sp"
        android:textStyle="bold" />

${calcRow([['buttonClear', '@string/clear', 'TonalButton'], ['buttonSign', '±', 'TonalButton'], ['buttonPercent', '%', 'TonalButton'], ['buttonDivide', '÷', 'TonalButton']])}

${calcRow([['b7', '7', 'OutlinedButton'], ['b8', '8', 'OutlinedButton'], ['b9', '9', 'OutlinedButton'], ['buttonMultiply', '×', 'TonalButton']])}

${calcRow([['b4', '4', 'OutlinedButton'], ['b5', '5', 'OutlinedButton'], ['b6', '6', 'OutlinedButton'], ['buttonMinus', '−', 'TonalButton']])}

${calcRow([['b1', '1', 'OutlinedButton'], ['b2', '2', 'OutlinedButton'], ['b3', '3', 'OutlinedButton'], ['buttonPlus', '+', 'TonalButton']])}

${calcRow([['b0', '0', 'OutlinedButton'], ['buttonDot', '.', 'OutlinedButton'], ['buttonEquals', '=', '']])}

</LinearLayout>
`,
    kotlin: (p, L) => {
      const c = lifecycleComments(L);
      const pl = L === 'pl';
      return `package ${p.pkg}

import android.os.Bundle
import android.widget.Button
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity

class MainActivity : AppCompatActivity() {

    private lateinit var display: TextView
    private lateinit var expression: TextView

    ${pl ? '// Aktualnie wpisywana liczba, poprzednia liczba i wybrane działanie' : '// The number being typed, the previous number and the chosen operation'}
    private var current = "0"
    private var previous: Double? = null
    private var operation: String? = null
    private var startNew = false

${c.onCreate}
    override fun onCreate(savedInstanceState: Bundle?) {
${c.superCall}
        super.onCreate(savedInstanceState)
${c.layout}
        setContentView(R.layout.activity_main)

        display = findViewById(R.id.display)
        expression = findViewById(R.id.expression)

        ${pl ? '// Przyciski cyfr: indeks na liście = cyfra' : '// Digit buttons: index in the list = digit'}
        val digits = listOf(R.id.b0, R.id.b1, R.id.b2, R.id.b3, R.id.b4, R.id.b5, R.id.b6, R.id.b7, R.id.b8, R.id.b9)
        digits.forEachIndexed { digit, id ->
            findViewById<Button>(id).setOnClickListener { typeDigit(digit.toString()) }
        }

        findViewById<Button>(R.id.buttonDot).setOnClickListener {
            if (startNew) { current = "0"; startNew = false }
            if (!current.contains(".")) current += "."
            show()
        }
        findViewById<Button>(R.id.buttonClear).setOnClickListener {
            current = "0"; previous = null; operation = null
            expression.text = ""
            show()
        }
        findViewById<Button>(R.id.buttonSign).setOnClickListener {
            current = if (current.startsWith("-")) current.substring(1) else "-$current"
            show()
        }
        findViewById<Button>(R.id.buttonPercent).setOnClickListener {
            current = format((current.toDoubleOrNull() ?: 0.0) / 100)
            show()
        }
        findViewById<Button>(R.id.buttonPlus).setOnClickListener { chooseOperation("+") }
        findViewById<Button>(R.id.buttonMinus).setOnClickListener { chooseOperation("−") }
        findViewById<Button>(R.id.buttonMultiply).setOnClickListener { chooseOperation("×") }
        findViewById<Button>(R.id.buttonDivide).setOnClickListener { chooseOperation("÷") }
        findViewById<Button>(R.id.buttonEquals).setOnClickListener {
            calculate()
            operation = null
            expression.text = ""
        }
    }

    private fun typeDigit(d: String) {
        if (startNew || current == "0") { current = d; startNew = false } else current += d
        show()
    }

    private fun chooseOperation(op: String) {
        if (operation != null && !startNew) calculate()
        previous = current.toDoubleOrNull()
        operation = op
        expression.text = "$current $op"
        startNew = true
    }

    private fun calculate() {
        val a = previous ?: return
        val b = current.toDoubleOrNull() ?: return
        val result = when (operation) {
            "+" -> a + b
            "−" -> a - b
            "×" -> a * b
            "÷" -> if (b == 0.0) null else a / b
            else -> b
        }
        current = if (result == null) getString(R.string.error) else format(result)
        previous = null
        startNew = true
        show()
    }

    ${pl ? '// 5.0 -> "5", 2.5 -> "2.5"' : '// 5.0 -> "5", 2.5 -> "2.5"'}
    private fun format(value: Double): String =
        if (value % 1.0 == 0.0) value.toLong().toString() else value.toString()

    private fun show() {
        display.text = current
    }
}
`;
    }
  };

  /* ======================= Lista zadań ======================= */
  T.todo = {
    strings: {
      hint_task: ['New task…', 'Nowe zadanie…'],
      add: ['Add', 'Dodaj'],
      empty: ['Nothing to do – add your first task!', 'Brak zadań – dodaj pierwsze!'],
      delete_title: ['Done?', 'Zrobione?'],
      delete_msg: ['Remove "%1$s" from the list?', 'Usunąć „%1$s” z listy?'],
      yes: ['Yes', 'Tak'],
      no: ['No', 'Nie'],
      count: ['Tasks: %1$d', 'Zadań: %1$d']
    },
    layout: () => `${HEAD}
<LinearLayout ${NS}
    android:id="@+id/main"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:orientation="vertical"
    android:padding="16dp"
    tools:context=".MainActivity">

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:gravity="center_vertical"
        android:orientation="horizontal">

        <EditText
            android:id="@+id/taskInput"
            android:layout_width="0dp"
            android:layout_height="wrap_content"
            android:layout_weight="1"
            android:hint="@string/hint_task"
            android:inputType="textCapSentences" />

        <Button
            android:id="@+id/addButton"
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:layout_marginStart="8dp"
            android:text="@string/add" />
    </LinearLayout>

    <TextView
        android:id="@+id/countText"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:layout_marginTop="12dp" />

    <ListView
        android:id="@+id/taskList"
        android:layout_width="match_parent"
        android:layout_height="0dp"
        android:layout_weight="1" />

</LinearLayout>
`,
    kotlin: (p, L) => {
      const c = lifecycleComments(L);
      const pl = L === 'pl';
      return `package ${p.pkg}

import android.os.Bundle
import android.widget.ArrayAdapter
import android.widget.Button
import android.widget.EditText
import android.widget.ListView
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity

class MainActivity : AppCompatActivity() {

    private val tasks = mutableListOf<String>()
    private lateinit var adapter: ArrayAdapter<String>
    private lateinit var countText: TextView

${c.onCreate}
    override fun onCreate(savedInstanceState: Bundle?) {
${c.superCall}
        super.onCreate(savedInstanceState)
${c.layout}
        setContentView(R.layout.activity_main)

        val input = findViewById<EditText>(R.id.taskInput)
        val list = findViewById<ListView>(R.id.taskList)
        countText = findViewById(R.id.countText)

        ${pl ? '// Wczytaj zapisane zadania (jeden tekst, zadania oddzielone znakiem nowej linii)' : '// Load saved tasks (one text, tasks separated by new lines)'}
        val saved = getSharedPreferences("todo", MODE_PRIVATE).getString("tasks", "") ?: ""
        if (saved.isNotEmpty()) tasks.addAll(saved.split("\\n"))

        adapter = ArrayAdapter(this, android.R.layout.simple_list_item_1, tasks)
        list.adapter = adapter

        findViewById<Button>(R.id.addButton).setOnClickListener {
            val text = input.text.toString().trim()
            if (text.isEmpty()) return@setOnClickListener
            tasks.add(text)
            adapter.notifyDataSetChanged()
            input.setText("")
            save()
        }

        ${pl ? '// Kliknięcie zadania pyta, czy je usunąć' : '// Tapping a task asks whether to remove it'}
        list.setOnItemClickListener { _, _, position, _ ->
            val task = tasks[position]
            AlertDialog.Builder(this)
                .setTitle(R.string.delete_title)
                .setMessage(getString(R.string.delete_msg, task))
                .setPositiveButton(R.string.yes) { _, _ ->
                    tasks.removeAt(position)
                    adapter.notifyDataSetChanged()
                    save()
                }
                .setNegativeButton(R.string.no, null)
                .show()
        }
        updateCount()
    }

    private fun save() {
        getSharedPreferences("todo", MODE_PRIVATE).edit().putString("tasks", tasks.joinToString("\\n")).apply()
        updateCount()
    }

    private fun updateCount() {
        countText.text = if (tasks.isEmpty()) getString(R.string.empty) else getString(R.string.count, tasks.size)
        if (tasks.size == 10) Toast.makeText(this, "10!", Toast.LENGTH_SHORT).show()
    }
}
`;
    }
  };

  /* ======================= Quiz ======================= */
  T.quiz = {
    strings: {
      question_no: ['Question %1$d of %2$d', 'Pytanie %1$d z %2$d'],
      check: ['Check', 'Sprawdź'],
      next: ['Next', 'Dalej'],
      choose: ['Choose an answer first', 'Najpierw wybierz odpowiedź'],
      correct: ['✅ Correct!', '✅ Dobrze!'],
      wrong: ['❌ Wrong – correct answer: %1$s', '❌ Źle – poprawna odpowiedź: %1$s'],
      result_title: ['Quiz finished', 'Koniec quizu'],
      result: ['Your score: %1$d / %2$d', 'Twój wynik: %1$d / %2$d'],
      again: ['Play again', 'Zagraj ponownie']
    },
    arrays: {
      quiz_questions: [
        ['Which language is used in this project?', 'What file describes the screen layout?', 'Which method starts an activity?'],
        ['Jakiego języka używa ten projekt?', 'Który plik opisuje wygląd ekranu?', 'Która metoda uruchamia aktywność?']],
      quiz_answers_0: [['Java', 'Kotlin', 'Swift'], ['Java', 'Kotlin', 'Swift']],
      quiz_answers_1: [['activity_main.xml', 'build.gradle.kts', 'strings.xml'], ['activity_main.xml', 'build.gradle.kts', 'strings.xml']],
      quiz_answers_2: [['onClick()', 'startActivity()', 'setContentView()'], ['onClick()', 'startActivity()', 'setContentView()']]
    },
    layout: () => `${HEAD}
<LinearLayout ${NS}
    android:id="@+id/main"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:orientation="vertical"
    android:padding="24dp"
    tools:context=".MainActivity">

    <TextView
        android:id="@+id/progressText"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content" />

    <ProgressBar
        android:id="@+id/progressBar"
        style="?android:attr/progressBarStyleHorizontal"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:layout_marginTop="8dp" />

    <TextView
        android:id="@+id/questionText"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:layout_marginTop="24dp"
        android:textSize="22sp"
        android:textStyle="bold" />

    <RadioGroup
        android:id="@+id/answers"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:layout_marginTop="16dp">

        <RadioButton
            android:id="@+id/answer0"
            android:layout_width="match_parent"
            android:layout_height="wrap_content" />

        <RadioButton
            android:id="@+id/answer1"
            android:layout_width="match_parent"
            android:layout_height="wrap_content" />

        <RadioButton
            android:id="@+id/answer2"
            android:layout_width="match_parent"
            android:layout_height="wrap_content" />
    </RadioGroup>

    <TextView
        android:id="@+id/feedbackText"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:layout_marginTop="12dp" />

    <Button
        android:id="@+id/actionButton"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:layout_marginTop="24dp"
        android:text="@string/check" />

</LinearLayout>
`,
    kotlin: (p, L) => {
      const c = lifecycleComments(L);
      const pl = L === 'pl';
      return `package ${p.pkg}

import android.os.Bundle
import android.widget.Button
import android.widget.ProgressBar
import android.widget.RadioButton
import android.widget.RadioGroup
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity

${pl ? '// Jedno pytanie: treść, odpowiedzi i numer poprawnej odpowiedzi' : '// One question: text, answers and the index of the correct answer'}
data class Question(val text: String, val answers: List<String>, val correct: Int)

class MainActivity : AppCompatActivity() {

    private val questions = mutableListOf<Question>()
    private var index = 0
    private var score = 0
    private var checked = false

    private lateinit var questionText: TextView
    private lateinit var progressText: TextView
    private lateinit var feedbackText: TextView
    private lateinit var progressBar: ProgressBar
    private lateinit var answers: RadioGroup
    private lateinit var actionButton: Button
    private lateinit var answerButtons: List<RadioButton>

${c.onCreate}
    override fun onCreate(savedInstanceState: Bundle?) {
${c.superCall}
        super.onCreate(savedInstanceState)
${c.layout}
        setContentView(R.layout.activity_main)

        questionText = findViewById(R.id.questionText)
        progressText = findViewById(R.id.progressText)
        feedbackText = findViewById(R.id.feedbackText)
        progressBar = findViewById(R.id.progressBar)
        answers = findViewById(R.id.answers)
        actionButton = findViewById(R.id.actionButton)
        answerButtons = listOf(findViewById(R.id.answer0), findViewById(R.id.answer1), findViewById(R.id.answer2))

        ${pl ? '// Pytania są w res/values/strings.xml (string-array), więc łatwo je przetłumaczyć' : '// Questions live in res/values/strings.xml (string-array), so they are easy to translate'}
        val texts = resources.getStringArray(R.array.quiz_questions)
        val answerArrays = listOf(R.array.quiz_answers_0, R.array.quiz_answers_1, R.array.quiz_answers_2)
        val correct = listOf(1, 0, 1)
        for (i in texts.indices) {
            questions.add(Question(texts[i], resources.getStringArray(answerArrays[i]).toList(), correct[i]))
        }
        progressBar.max = questions.size

        actionButton.setOnClickListener {
            if (!checked) checkAnswer() else nextQuestion()
        }
        showQuestion()
    }

    private fun showQuestion() {
        val q = questions[index]
        progressText.text = getString(R.string.question_no, index + 1, questions.size)
        progressBar.progress = index
        questionText.text = q.text
        answers.clearCheck()
        answerButtons.forEachIndexed { i, button -> button.text = q.answers[i] }
        feedbackText.text = ""
        actionButton.setText(R.string.check)
        checked = false
    }

    private fun checkAnswer() {
        val selected = answerButtons.indexOfFirst { it.isChecked }
        if (selected == -1) {
            Toast.makeText(this, R.string.choose, Toast.LENGTH_SHORT).show()
            return
        }
        val q = questions[index]
        if (selected == q.correct) {
            score++
            feedbackText.text = getString(R.string.correct)
        } else {
            feedbackText.text = getString(R.string.wrong, q.answers[q.correct])
        }
        checked = true
        actionButton.setText(R.string.next)
    }

    private fun nextQuestion() {
        index++
        if (index < questions.size) {
            showQuestion()
            return
        }
        progressBar.progress = questions.size
        AlertDialog.Builder(this)
            .setTitle(R.string.result_title)
            .setMessage(getString(R.string.result, score, questions.size))
            .setPositiveButton(R.string.again) { _, _ ->
                index = 0
                score = 0
                showQuestion()
            }
            .setCancelable(false)
            .show()
    }
}
`;
    }
  };

  /* ======================= Logowanie (ViewBinding, 2 aktywności) ======================= */
  T.login = {
    strings: {
      title: ['Sign in', 'Logowanie'], email: ['E-mail', 'E-mail'], password: ['Password', 'Hasło'],
      login: ['Log in', 'Zaloguj'], remember: ['Remember me', 'Zapamiętaj mnie'],
      error_input: ['Enter e-mail and password (min. 4 chars)', 'Podaj e-mail i hasło (min. 4 znaki)'],
      invalid: ['Invalid data', 'Nieprawidłowe dane'],
      welcome: ['Welcome, %1$s!', 'Witaj, %1$s!'], logout: ['Log out', 'Wyloguj']
    },
    layout: () => `${HEAD}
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
        android:autofillHints="emailAddress"
        android:hint="@string/email"
        android:inputType="textEmailAddress" />

    <EditText
        android:id="@+id/editPassword"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:layout_marginTop="8dp"
        android:autofillHints="password"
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
    kotlin: (p, L) => {
      const c = lifecycleComments(L);
      const pl = L === 'pl';
      return `package ${p.pkg}

import android.content.Intent
import android.os.Bundle
import android.view.View
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import ${p.pkg}.databinding.ActivityMainBinding

class MainActivity : AppCompatActivity() {

    ${pl ? '// ViewBinding: klasa wygenerowana z activity_main.xml (włączona w app/build.gradle.kts)' : '// ViewBinding: class generated from activity_main.xml (enabled in app/build.gradle.kts)'}
    private lateinit var binding: ActivityMainBinding

${c.onCreate}
    override fun onCreate(savedInstanceState: Bundle?) {
${c.superCall}
        super.onCreate(savedInstanceState)
        binding = ActivityMainBinding.inflate(layoutInflater)
        setContentView(binding.root)

        binding.buttonLogin.setOnClickListener {
            val email = binding.editEmail.text.toString().trim()
            val password = binding.editPassword.text.toString()
            if (email.isEmpty() || password.length < 4) {
                binding.editEmail.error = getString(R.string.error_input)
                Toast.makeText(this, R.string.invalid, Toast.LENGTH_SHORT).show()
            } else {
                binding.progress.visibility = View.VISIBLE
                ${pl ? '// Intent uruchamia drugi ekran i przekazuje mu e-mail' : '// An Intent starts the second screen and passes the e-mail to it'}
                val intent = Intent(this, SecondActivity::class.java)
                intent.putExtra("email", email)
                startActivity(intent)
                binding.progress.visibility = View.GONE
            }
        }
    }
}
`;
    },
    extraFiles: (p, L, dir, appSrc) => ({
      [`${dir}/SecondActivity.kt`]: `package ${p.pkg}

import android.os.Bundle
import android.widget.Button
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity

class SecondActivity : AppCompatActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_second)

        val email = intent.getStringExtra("email") ?: ""
        findViewById<TextView>(R.id.welcome).text = getString(R.string.welcome, email)
        findViewById<Button>(R.id.buttonLogout).setOnClickListener {
            finish()
        }
    }
}
`,
      [`${appSrc}/res/layout/activity_second.xml`]: `${HEAD}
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
        android:textSize="22sp" />

    <Button
        android:id="@+id/buttonLogout"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:layout_marginTop="16dp"
        android:text="@string/logout" />

</LinearLayout>
`
    }),
    activities: ['MainActivity', 'SecondActivity']
  };

  /* ======================= Wszystkie kontrolki ======================= */
  T.showcase = {
    strings: {
      header: ['All controls', 'Wszystkie kontrolki'], name_hint: ['Name', 'Imię'], say_hello: ['Say hello', 'Przywitaj się'],
      favorite: ['Favorite', 'Ulubione'], checkbox: ['CheckBox', 'Pole wyboru'], option_a: ['Option A', 'Opcja A'], option_b: ['Option B', 'Opcja B'],
      switch_label: ['Switch', 'Przełącznik'], card_text: ['MaterialCardView with text', 'Karta MaterialCardView z tekstem'],
      hello_title: ['Hello', 'Cześć'], nice_to_meet: ['Nice to meet you, %1$s!', 'Miło cię poznać, %1$s!'], type_name: ['Type your name first', 'Najpierw wpisz imię'],
      checkbox_off: ['Checkbox is off', 'Pole wyboru wyłączone'], progress_value: ['Progress: %1$d', 'Postęp: %1$d'], ok: ['OK', 'OK']
    },
    arrays: { planets: [['Mercury', 'Venus', 'Earth', 'Mars'], ['Merkury', 'Wenus', 'Ziemia', 'Mars']] },
    layout: () => `${HEAD}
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
            android:hint="@string/name_hint">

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
                android:text="@string/say_hello" />

            <ImageButton
                android:id="@+id/imageButton"
                android:layout_width="wrap_content"
                android:layout_height="wrap_content"
                android:layout_marginStart="8dp"
                android:contentDescription="@string/favorite"
                android:src="@android:drawable/btn_star_big_on" />
        </LinearLayout>

        <CheckBox
            android:id="@+id/checkBox"
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:checked="true"
            android:text="@string/checkbox" />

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
                android:text="@string/option_a" />

            <RadioButton
                android:id="@+id/radioB"
                android:layout_width="wrap_content"
                android:layout_height="wrap_content"
                android:text="@string/option_b" />
        </RadioGroup>

        <com.google.android.material.materialswitch.MaterialSwitch
            android:id="@+id/switchDark"
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:text="@string/switch_label" />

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
                android:text="@string/card_text" />
        </com.google.android.material.card.MaterialCardView>

        <CalendarView
            android:id="@+id/calendarView"
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:layout_marginTop="12dp" />

    </LinearLayout>
</ScrollView>
`,
    kotlin: (p, L) => {
      const c = lifecycleComments(L);
      return `package ${p.pkg}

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

${c.onCreate}
    override fun onCreate(savedInstanceState: Bundle?) {
${c.superCall}
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        val header = findViewById<TextView>(R.id.header)
        val input = findViewById<TextInputEditText>(R.id.inputName)
        val checkBox = findViewById<CheckBox>(R.id.checkBox)

        findViewById<Button>(R.id.buttonHello).setOnClickListener {
            val name = input.text.toString()
            if (name.isEmpty()) {
                Toast.makeText(this, R.string.type_name, Toast.LENGTH_SHORT).show()
            } else {
                AlertDialog.Builder(this)
                    .setTitle(R.string.hello_title)
                    .setMessage(getString(R.string.nice_to_meet, name))
                    .setPositiveButton(R.string.ok, null)
                    .show()
            }
        }

        checkBox.setOnCheckedChangeListener { _, isChecked ->
            header.text = getString(if (isChecked) R.string.header else R.string.checkbox_off)
        }

        findViewById<SeekBar>(R.id.seekBar).setOnSeekBarChangeListener(object : SeekBar.OnSeekBarChangeListener {
            override fun onProgressChanged(seekBar: SeekBar?, progress: Int, fromUser: Boolean) {
                header.text = getString(R.string.progress_value, progress)
            }
            override fun onStartTrackingTouch(seekBar: SeekBar?) {}
            override fun onStopTrackingTouch(seekBar: SeekBar?) {}
        })
    }
}
`;
    }
  };

  CC.templateSources = T;
  CC.templateOrder = ['empty', 'counter', 'clicker', 'calculator', 'todo', 'quiz', 'login', 'showcase'];
})();
