package com.neuroninja.app

import android.app.Notification
import android.content.Context
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import org.json.JSONArray
import org.json.JSONObject

class NinjaFinanceNotificationListener : NotificationListenerService() {

    companion object {
        const val PREFS_NAME = "ninja_finance_capture"
        const val KEY_QUEUE = "pending_notifications_json"
        private const val MAX_QUEUE_SIZE = 100

        private val TRUSTED_FINANCE_PACKAGES = setOf(
            "com.google.android.apps.nbu.paisa.user",
            "com.phonepe.app",
            "net.one97.paytm",
            "in.org.npci.upiapp",
            "com.dreamplug.androidapp",
            "com.csam.icici.bank.imobile",
            "com.sbi.lotusintouch",
            "com.snapwork.hdfc",
            "com.axis.mobile",
            "com.msf.kbank.mobile",
            "com.google.android.apps.messaging",
            "com.samsung.android.messaging",
            "com.android.mms"
        )
        private val FINANCE_HINTS = listOf(
            "debited", "credited", "spent", "paid", "received",
            "rs.", "rs ", "inr", "₹", "upi", "utr", "a/c", "acct", "card"
        )
        private val OTP_HINTS = listOf("otp", "one time password", "verification code", "do not share")
    }

    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        if (sbn == null) return
        val pkg = sbn.packageName ?: return
        if (pkg == packageName) return
        if (pkg !in TRUSTED_FINANCE_PACKAGES) return

        val extras = sbn.notification?.extras ?: return
        val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString() ?: ""
        val bigText = extras.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString()
        val text = bigText ?: extras.getCharSequence(Notification.EXTRA_TEXT)?.toString() ?: ""
        val combined = "$title $text".trim()
        if (combined.length < 10) return

        val lower = combined.lowercase()
        if (OTP_HINTS.any { lower.contains(it) }) return
        if (!FINANCE_HINTS.any { lower.contains(it) }) return

        try {
            val prefs = applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            val raw = prefs.getString(KEY_QUEUE, "[]") ?: "[]"
            val arr = JSONArray(raw)

            val entry = JSONObject().apply {
                put("packageName", pkg)
                put("title", title)
                put("text", combined)
                put("timestampMs", sbn.postTime)
            }
            arr.put(entry)

            while (arr.length() > MAX_QUEUE_SIZE) {
                arr.remove(0)
            }
            prefs.edit().putString(KEY_QUEUE, arr.toString()).apply()
        } catch (_: Exception) {
            // Keep listener resilient
        }
    }
}
