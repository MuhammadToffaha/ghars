package com.toffaha.ghars

import android.content.Context
import androidx.work.*
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.File
import java.util.Calendar
import java.util.concurrent.TimeUnit

object Prefs {
    @Volatile var inForeground = false
    fun p(ctx: Context) = ctx.getSharedPreferences("prefs", Context.MODE_PRIVATE)
    fun get(ctx: Context, k: String, d: String): String = p(ctx).getString(k, d) ?: d
    fun set(ctx: Context, k: String, v: String) {
        p(ctx).edit().putString(k, v).apply()
        if (k == "auto" || k == "wifi") UpdateWorker.schedule(ctx)
    }
    fun auto(ctx: Context) = get(ctx, "auto", "true") == "true"
    fun wifi(ctx: Context) = get(ctx, "wifi", "true") == "true"
}

/** 🤫 Once a day: silent self-update. */
class UpdateWorker(ctx: Context, params: WorkerParameters) : CoroutineWorker(ctx, params) {
    override suspend fun doWork(): Result {
        val ctx = applicationContext
        if (!Prefs.auto(ctx)) return Result.success()
        val rel = try { withContext(Dispatchers.IO) { Updater.latest() } } catch (e: Exception) { return Result.retry() }
            ?: return Result.success()
        if (rel.code <= BuildConfig.VERSION_CODE || Prefs.inForeground) return Result.success()
        if (!Updater.canInstall(ctx)) {
            Notify.show(ctx, 3, "🎁 تحديث جديد لغرس", "افتح التطبيق للسماح بالتحديث التلقائي", ctx.packageManager.getLaunchIntentForPackage(ctx.packageName))
            return Result.success()
        }
        return try {
            val f = withContext(Dispatchers.IO) { Updater.download(ctx, rel.url) {} }
            if (Prefs.inForeground) return Result.success()
            withContext(Dispatchers.IO) { Updater.install(ctx, f) }
            Result.success()
        } catch (e: Exception) { Result.retry() }
    }

    companion object {
        private const val PERIODIC = "ghars-daily"
        /** Silent update right after the user leaves the app (at most once an hour). */
        fun now(ctx: Context) {
            if (!Prefs.auto(ctx)) return
            val p = ctx.getSharedPreferences("silent-update", Context.MODE_PRIVATE)
            if (System.currentTimeMillis() - p.getLong("at", 0) < 3_600_000) return
            p.edit().putLong("at", System.currentTimeMillis()).apply()
            val req = OneTimeWorkRequestBuilder<UpdateWorker>()
                .setConstraints(Constraints.Builder()
                    .setRequiredNetworkType(if (Prefs.wifi(ctx)) NetworkType.UNMETERED else NetworkType.CONNECTED).build())
                .setInitialDelay(15, TimeUnit.SECONDS)
                .build()
            WorkManager.getInstance(ctx).enqueueUniqueWork("silent-update-now", ExistingWorkPolicy.KEEP, req)
        }
        fun schedule(ctx: Context) {
            val req = PeriodicWorkRequestBuilder<UpdateWorker>(24, TimeUnit.HOURS)
                .setConstraints(Constraints.Builder()
                    .setRequiredNetworkType(if (Prefs.wifi(ctx)) NetworkType.UNMETERED else NetworkType.CONNECTED)
                    .setRequiresBatteryNotLow(true).build())
                .build()
            WorkManager.getInstance(ctx).enqueueUniquePeriodicWork(PERIODIC, ExistingPeriodicWorkPolicy.UPDATE, req)
        }
    }
}

/** ⏰ Daily review reminder: lists the children who have not reached today's target yet. */
class ReminderWorker(ctx: Context, params: WorkerParameters) : CoroutineWorker(ctx, params) {
    override suspend fun doWork(): Result {
        val ctx = applicationContext
        val c = Calendar.getInstance()
        val today = String.format("%04d-%02d-%02d", c.get(Calendar.YEAR), c.get(Calendar.MONTH) + 1, c.get(Calendar.DAY_OF_MONTH))
        val left = mutableListOf<String>()
        runCatching {
            val kids = JSONObject(File(ctx.filesDir, "data.json").readText()).getJSONArray("kids")
            for (i in 0 until kids.length()) {
                val k = kids.getJSONObject(i)
                // 🌴 rest day (Friday by default): no reminder. JS weekday: 0 = Sunday
                val off = k.optJSONArray("off"); val wd = c.get(Calendar.DAY_OF_WEEK) - 1
                if (off != null && (0 until off.length()).any { off.optInt(it) == wd }) continue
                val min = k.optJSONObject("log")?.optJSONObject(today)?.optDouble("min", 0.0) ?: 0.0
                if (min < k.optDouble("target", 60.0)) left.add(k.optString("name"))
            }
        }
        if (left.isNotEmpty()) Notify.show(ctx, 7, "⏰ وقت مراجعة القرآن 🌱", "لسه مراجعة النهارده: " + left.joinToString("، "),
            ctx.packageManager.getLaunchIntentForPackage(ctx.packageName))
        return Result.success()
    }

    companion object {
        private const val NAME = "ghars-remind"
        /** "HH:mm" → a daily job starting at that time ("" = off). Android may shift it by a few minutes to save battery. */
        fun schedule(ctx: Context, time: String) {
            val wm = WorkManager.getInstance(ctx)
            val parts = time.split(":").mapNotNull { it.trim().toIntOrNull() }
            if (parts.size != 2) { wm.cancelUniqueWork(NAME); return }
            val now = Calendar.getInstance()
            val at = (now.clone() as Calendar).apply { set(Calendar.HOUR_OF_DAY, parts[0]); set(Calendar.MINUTE, parts[1]); set(Calendar.SECOND, 0) }
            if (!at.after(now)) at.add(Calendar.DAY_OF_MONTH, 1)
            val req = PeriodicWorkRequestBuilder<ReminderWorker>(24, TimeUnit.HOURS)
                .setInitialDelay(at.timeInMillis - now.timeInMillis, TimeUnit.MILLISECONDS).build()
            wm.enqueueUniquePeriodicWork(NAME, ExistingPeriodicWorkPolicy.UPDATE, req)
        }
    }
}
