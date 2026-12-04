package com.neuroninja.app

import android.Manifest
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.provider.Settings
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import org.json.JSONArray
import org.json.JSONObject

class NinjaFinanceCaptureModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    override fun getName(): String = "NinjaFinanceCaptureModule"

    @ReactMethod
    fun isNotificationAccessEnabled(promise: Promise) {
        try {
            val enabled = Settings.Secure.getString(
                reactContext.contentResolver,
                "enabled_notification_listeners"
            ) ?: ""
            val component = ComponentName(reactContext, NinjaFinanceNotificationListener::class.java)
            val isEnabled = enabled.contains(component.flattenToString()) ||
                enabled.contains(component.flattenToShortString())
            promise.resolve(isEnabled)
        } catch (e: Exception) {
            promise.resolve(false)
        }
    }

    @ReactMethod
    fun openNotificationAccessSettings() {
        val intent = Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        reactContext.startActivity(intent)
    }

    @ReactMethod
    fun drainPendingNotifications(promise: Promise) {
        try {
            val prefs = reactContext.getSharedPreferences(
                NinjaFinanceNotificationListener.PREFS_NAME,
                Context.MODE_PRIVATE
            )
            val raw = prefs.getString(NinjaFinanceNotificationListener.KEY_QUEUE, "[]") ?: "[]"
            prefs.edit().putString(NinjaFinanceNotificationListener.KEY_QUEUE, "[]").apply()
            promise.resolve(raw)
        } catch (e: Exception) {
            promise.resolve("[]")
        }
    }

    @ReactMethod
    fun readRecentBankSms(days: Int, promise: Promise) {
        val granted = ContextCompat.checkSelfPermission(
            reactContext,
            Manifest.permission.READ_SMS
        ) == PackageManager.PERMISSION_GRANTED

        if (!granted) {
            promise.resolve("{\"permissionRequired\":true,\"items\":[]}")
            return
        }

        try {
            val cutoffMs = System.currentTimeMillis() - (days.coerceIn(1, 90) * 86400_000L)
            val results = JSONArray()
            val cursor = reactContext.contentResolver.query(
                Uri.parse("content://sms/inbox"),
                arrayOf("address", "body", "date"),
                "date >= ?",
                arrayOf(cutoffMs.toString()),
                "date DESC LIMIT 150"
            )
            cursor?.use {
                val addrIdx = it.getColumnIndex("address")
                val bodyIdx = it.getColumnIndex("body")
                val dateIdx = it.getColumnIndex("date")
                while (it.moveToNext()) {
                    val body = if (bodyIdx >= 0) it.getString(bodyIdx) ?: "" else ""
                    val addr = if (addrIdx >= 0) it.getString(addrIdx) ?: "" else ""
                    val dateMs = if (dateIdx >= 0) it.getLong(dateIdx) else System.currentTimeMillis()
                    val obj = JSONObject().apply {
                        put("address", addr)
                        put("body", body)
                        put("timestampMs", dateMs)
                    }
                    results.put(obj)
                }
            }
            val out = JSONObject().apply {
                put("permissionRequired", false)
                put("items", results)
            }
            promise.resolve(out.toString())
        } catch (e: Exception) {
            promise.resolve("{\"permissionRequired\":false,\"items\":[]}")
        }
    }
}
