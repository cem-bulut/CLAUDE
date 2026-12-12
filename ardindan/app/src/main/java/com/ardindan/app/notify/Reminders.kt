package com.ardindan.app.notify

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.Worker
import androidx.work.WorkerParameters
import com.ardindan.app.MainActivity
import com.ardindan.app.R
import com.ardindan.app.data.CaseRepository
import com.ardindan.app.domain.Deadline
import com.ardindan.app.domain.Deadlines
import com.ardindan.app.model.CaseFile
import com.ardindan.app.ui.Fmt
import java.time.LocalDate
import java.util.concurrent.TimeUnit

object Reminders {

    private const val CHANNEL_ID = "deadlines"
    private const val WORK_NAME = "deadline-check"

    /** Bir sürenin son gününe bu kadar gün kala hatırlatılır. */
    private val thresholds = listOf(0, 1, 3, 7, 14, 30)

    fun setup(context: Context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "Yasal süre hatırlatmaları",
                NotificationManager.IMPORTANCE_HIGH,
            ).apply { description = "Mirası ret, veraset vergisi gibi sürelerin son günlerini hatırlatır." }
            context.getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
        }
        val request = PeriodicWorkRequestBuilder<DeadlineWorker>(12, TimeUnit.HOURS).build()
        WorkManager.getInstance(context)
            .enqueueUniquePeriodicWork(WORK_NAME, ExistingPeriodicWorkPolicy.KEEP, request)
    }

    fun canNotify(context: Context): Boolean =
        (Build.VERSION.SDK_INT < 33 ||
            ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) ==
            PackageManager.PERMISSION_GRANTED) &&
            NotificationManagerCompat.from(context).areNotificationsEnabled()

    /** Hangi eşiğe girildiğini döndürür; hatırlatma gerekmiyorsa null. -1 = süre yeni geçti. */
    fun bucketFor(daysLeft: Long): Int? = when {
        daysLeft < -3 -> null
        daysLeft < 0 -> -1
        else -> thresholds.firstOrNull { daysLeft <= it }
    }

    fun check(context: Context, today: LocalDate = LocalDate.now()) {
        if (!canNotify(context)) return
        val prefs = context.getSharedPreferences("reminders", Context.MODE_PRIVATE)
        val sent = prefs.getStringSet("sent", emptySet()).orEmpty().toMutableSet()
        var changed = false
        for (c in CaseRepository.cases.value) {
            for (d in Deadlines.compute(c)) {
                if (c.task(d.taskId).done) continue
                val left = Deadlines.daysLeft(d, today)
                val bucket = bucketFor(left) ?: continue
                val key = "${c.id}|${d.id}|${d.date}|$bucket"
                if (key in sent) continue
                show(context, c, d, left)
                sent += key
                changed = true
            }
        }
        if (changed) prefs.edit().putStringSet("sent", sent).apply()
    }

    private fun show(context: Context, c: CaseFile, d: Deadline, left: Long) {
        val open = Intent(context, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            putExtra(MainActivity.EXTRA_CASE_ID, c.id)
        }
        val pi = PendingIntent.getActivity(
            context,
            (c.id + d.id).hashCode(),
            open,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        val text = "${c.displayName}: ${Fmt.countdown(left)} (son gün ${Fmt.date(d.date)})"
        val n = NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle(d.title)
            .setContentText(text)
            .setStyle(NotificationCompat.BigTextStyle().bigText("$text\n${d.explanation}"))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setContentIntent(pi)
            .setAutoCancel(true)
            .build()
        try {
            NotificationManagerCompat.from(context).notify((c.id + d.id).hashCode(), n)
        } catch (_: SecurityException) {
            // İzin bu arada geri alınmış olabilir.
        }
    }
}

class DeadlineWorker(context: Context, params: WorkerParameters) : Worker(context, params) {
    override fun doWork(): Result {
        CaseRepository.init(applicationContext)
        Reminders.check(applicationContext)
        return Result.success()
    }
}
