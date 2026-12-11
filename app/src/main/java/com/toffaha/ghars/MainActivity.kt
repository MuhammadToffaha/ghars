package com.toffaha.ghars

import android.Manifest
import android.annotation.SuppressLint
import android.content.ActivityNotFoundException
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.FileProvider
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import org.json.JSONObject
import java.io.File
import java.util.concurrent.Executors
import android.view.ViewGroup.LayoutParams as ViewGroupLP

/** 🌱 غرس — Quran memorization & daily review for the kids. UI = assets/www (HTML/JS), this class = native bridge "Gr". */
class MainActivity : AppCompatActivity() {
    private lateinit var web: WebView
    private val io = Executors.newSingleThreadExecutor()

    companion object { @Volatile var instance: MainActivity? = null }

    private val picker = registerForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        if (uri == null) return@registerForActivityResult
        io.execute {
            val text = runCatching { contentResolver.openInputStream(uri)!!.bufferedReader().use { it.readText() } }.getOrDefault("")
            js("App.onImport(${JSONObject.quote(text)})")
        }
    }
    private val notifPerm = registerForActivityResult(ActivityResultContracts.RequestPermission()) { }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        instance = this
        val root = FrameLayout(this).apply { setBackgroundColor(Color.parseColor("#F3F6EF")) }
        web = WebView(this).apply {
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.textZoom = 100
            setBackgroundColor(Color.TRANSPARENT)
            addJavascriptInterface(Bridge(), "Gr")
            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(v: WebView, req: WebResourceRequest): Boolean {
                    if (req.url.scheme == "file") return false
                    openIntent(Intent(Intent.ACTION_VIEW, req.url)); return true
                }
            }
        }
        root.addView(web)
        setContentView(root)
        // Android 15 draws edge-to-edge: keep the page out of the status / nav bars.
        ViewCompat.setOnApplyWindowInsetsListener(root) { v, ins ->
            val b = ins.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.ime())
            v.setPadding(b.left, b.top, b.right, b.bottom); WindowInsetsCompat.CONSUMED
        }
        web.loadUrl("file:///android_asset/www/index.html")

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                val r = reader
                if (r != null) { if (r.canGoBack()) r.goBack() else closeReader(); return }
                web.evaluateJavascript("App.back()") { res -> if (res != "true") finish() }
            }
        })
        if (Build.VERSION.SDK_INT >= 33) notifPerm.launch(Manifest.permission.POST_NOTIFICATIONS)
        UpdateWorker.schedule(this)
    }

    override fun onResume() { super.onResume(); Prefs.inForeground = true; js("window.App&&App.resume()") }
    override fun onPause() { super.onPause(); Prefs.inForeground = false; js("window.App&&App.pause()") }
    override fun onStop() { super.onStop(); UpdateWorker.now(this) }
    override fun onDestroy() { if (instance === this) instance = null; super.onDestroy() }

    // ---------- 📖 in-app Quran reader (quran.com only) ----------
    private var reader: WebView? = null
    private var readerBox: android.widget.LinearLayout? = null
    private fun quranHost(u: Uri) = u.scheme == "https" && (u.host ?: "").let { it == "quran.com" || it.endsWith(".quran.com") }

    @SuppressLint("SetJavaScriptEnabled")
    fun openReader(url: String, title: String) = runOnUiThread {
        val target = Uri.parse(url); if (!quranHost(target)) return@runOnUiThread
        val existing = reader
        if (existing != null) { existing.loadUrl(url); return@runOnUiThread }
        val dp = resources.displayMetrics.density
        val green = Color.parseColor("#1F8A5B")
        val box = android.widget.LinearLayout(this).apply { orientation = android.widget.LinearLayout.VERTICAL; setBackgroundColor(Color.WHITE); isClickable = true }
        val bar = android.widget.LinearLayout(this).apply {
            orientation = android.widget.LinearLayout.HORIZONTAL; gravity = android.view.Gravity.CENTER_VERTICAL
            setBackgroundColor(green); setPadding((12 * dp).toInt(), (8 * dp).toInt(), (12 * dp).toInt(), (8 * dp).toInt())
            layoutDirection = android.view.View.LAYOUT_DIRECTION_RTL
        }
        val close = android.widget.Button(this).apply {
            text = "✕ رجوع"; textSize = 18f; setTextColor(green); isAllCaps = false
            background = android.graphics.drawable.GradientDrawable().apply { setColor(Color.WHITE); cornerRadius = 18 * dp }
            setPadding((18 * dp).toInt(), 0, (18 * dp).toInt(), 0)
            setOnClickListener { closeReader() }
        }
        val name = android.widget.TextView(this).apply {
            text = "📖 $title"; textSize = 19f; setTextColor(Color.WHITE); setTypeface(typeface, android.graphics.Typeface.BOLD)
            setPadding((12 * dp).toInt(), 0, (12 * dp).toInt(), 0); maxLines = 1; ellipsize = android.text.TextUtils.TruncateAt.END
        }
        bar.addView(name, android.widget.LinearLayout.LayoutParams(0, ViewGroupLP.WRAP_CONTENT, 1f))
        bar.addView(close, android.widget.LinearLayout.LayoutParams(ViewGroupLP.WRAP_CONTENT, (48 * dp).toInt()))
        val prog = android.widget.ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal).apply { max = 100 }
        val w = WebView(this).apply {
            settings.javaScriptEnabled = true; settings.domStorageEnabled = true; settings.mediaPlaybackRequiresUserGesture = true
            webViewClient = object : WebViewClient() {
                // stay on quran.com: other links are blocked (kids)
                override fun shouldOverrideUrlLoading(v: WebView, req: WebResourceRequest): Boolean {
                    if (quranHost(req.url)) return false
                    Toast.makeText(this@MainActivity, "📖 القرآن بس هنا 🙂", Toast.LENGTH_SHORT).show(); return true
                }
            }
            webChromeClient = object : android.webkit.WebChromeClient() {
                override fun onProgressChanged(v: WebView, p: Int) { prog.progress = p; prog.visibility = if (p >= 100) android.view.View.GONE else android.view.View.VISIBLE }
            }
        }
        box.addView(bar, android.widget.LinearLayout.LayoutParams(ViewGroupLP.MATCH_PARENT, ViewGroupLP.WRAP_CONTENT))
        box.addView(prog, android.widget.LinearLayout.LayoutParams(ViewGroupLP.MATCH_PARENT, (4 * dp).toInt()))
        box.addView(w, android.widget.LinearLayout.LayoutParams(ViewGroupLP.MATCH_PARENT, 0, 1f))
        (web.parent as FrameLayout).addView(box, FrameLayout.LayoutParams(ViewGroupLP.MATCH_PARENT, ViewGroupLP.MATCH_PARENT))
        reader = w; readerBox = box
        w.loadUrl(url)
    }
    fun closeReader() = runOnUiThread {
        val w = reader ?: return@runOnUiThread
        w.stopLoading(); w.loadUrl("about:blank")
        (readerBox?.parent as? FrameLayout)?.removeView(readerBox)
        w.destroy(); reader = null; readerBox = null
    }

    fun js(code: String) = runOnUiThread { runCatching { web.evaluateJavascript(code, null) } }
    fun installMsg(m: String) = js("App.onInstallMsg(${JSONObject.quote(m)})")
    private fun openIntent(i: Intent) = runOnUiThread {
        try { startActivity(i) } catch (e: ActivityNotFoundException) { Toast.makeText(this, "⚠️ مفيش تطبيق يفتح ده", Toast.LENGTH_SHORT).show() }
    }

    private val dataFile get() = File(filesDir, "data.json")

    inner class Bridge {
        @JavascriptInterface fun load(): String = runCatching { dataFile.readText() }.getOrDefault("")

        /** atomic write + one safety copy per day (7 kept) */
        @JavascriptInterface fun save(json: String) {
            synchronized(this) {
                val tmp = File(filesDir, "data.tmp")
                tmp.writeText(json)
                val day = File(filesDir, "data-" + android.text.format.DateFormat.format("yyyyMMdd", System.currentTimeMillis()) + ".bak")
                if (dataFile.exists() && !day.exists()) {
                    dataFile.copyTo(day, overwrite = true)
                    filesDir.listFiles { f -> f.name.endsWith(".bak") }?.sortedBy { it.name }?.dropLast(7)?.forEach { it.delete() }
                }
                if (!tmp.renameTo(dataFile)) { dataFile.writeText(json); tmp.delete() }
            }
        }

        @JavascriptInterface fun version(): String = BuildConfig.VERSION_NAME
        @JavascriptInterface fun versionCode(): Int = BuildConfig.VERSION_CODE
        @JavascriptInterface fun getPref(k: String, d: String): String = Prefs.get(this@MainActivity, k, d)
        @JavascriptInterface fun setPref(k: String, v: String) = Prefs.set(this@MainActivity, k, v)

        /** ⏱️ keep the screen on while the review timer runs */
        @JavascriptInterface fun keepOn(on: Boolean) = runOnUiThread {
            if (on) window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) else window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        }
        @JavascriptInterface fun setReminder(time: String) {
            if (Prefs.get(this@MainActivity, "remindAt", "") == time) return
            Prefs.set(this@MainActivity, "remindAt", time); ReminderWorker.schedule(this@MainActivity, time)
        }
        @JavascriptInterface fun theme(dark: Boolean) = runOnUiThread {
            val c = Color.parseColor(if (dark) "#0F1712" else "#F3F6EF")
            (web.parent as FrameLayout).setBackgroundColor(c)
            @Suppress("DEPRECATION") run { window.statusBarColor = c; window.navigationBarColor = c }
            WindowCompat.getInsetsController(window, web).isAppearanceLightStatusBars = !dark
        }

        @JavascriptInterface fun checkUpdate() = io.execute {
            val r = runCatching { Updater.latest() }.getOrNull()
            js("App.onUpdate(${JSONObject.quote(r?.json() ?: "")})")
        }
        @JavascriptInterface fun installUpdate(url: String) = io.execute {
            val ctx = this@MainActivity
            if (!Updater.canInstall(ctx)) {
                installMsg("🔐 فعّل \"تثبيت التطبيقات\" لغرس وارجع اضغط حدّث"); Updater.askInstallPermission(ctx); return@execute
            }
            try {
                var last = -1
                val f = Updater.download(ctx, url) { p -> val pc = (p * 100).toInt(); if (pc != last) { last = pc; js("App.onProgress($p)") } }
                installMsg("📦 بيتثبت…")
                Updater.install(ctx, f)
            } catch (e: Exception) { installMsg("⚠️ فشل التحميل: ${e.message}") }
        }

        @JavascriptInterface fun share(text: String) =
            openIntent(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text), "مشاركة"))
        @JavascriptInterface fun openQuran(url: String, title: String) = openReader(url, title)
        @JavascriptInterface fun openUrl(url: String) = openIntent(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
        @JavascriptInterface fun shareFile(name: String, content: String, mime: String) {
            val dir = File(cacheDir, "share").apply { mkdirs() }
            val f = File(dir, name.replace(Regex("[\\\\/:*?\"<>|]"), "_")).apply { writeText(content) }
            val uri = FileProvider.getUriForFile(this@MainActivity, "$packageName.files", f)
            openIntent(Intent.createChooser(Intent(Intent.ACTION_SEND).setType(mime).putExtra(Intent.EXTRA_STREAM, uri)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION), "حفظ / مشاركة"))
        }
        @JavascriptInterface fun importBackup() = runOnUiThread { picker.launch("*/*") }
    }
}
