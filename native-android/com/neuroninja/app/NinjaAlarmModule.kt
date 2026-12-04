package com.neuroninja.app

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import android.provider.Settings
import android.util.Log
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import org.json.JSONObject
import java.util.Calendar

object NinjaAlarmSchedulerHelper {
  private const val PREFS_NAME = "neuroninja_native_alarms"
  private const val TAG = "NinjaAlarmScheduler"

  fun canScheduleExact(context: Context): Boolean {
    val am = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return false
    return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      am.canScheduleExactAlarms()
    } else {
      true
    }
  }

  fun computeNextTriggerMillis(hour: Int, minute: Int, daysCsv: String): Long {
    val allowedDays = daysCsv.split(",")
      .mapNotNull { it.trim().toIntOrNull() }
      .toSet()

    val now = Calendar.getInstance()
    val candidate = Calendar.getInstance().apply {
      set(Calendar.HOUR_OF_DAY, hour)
      set(Calendar.MINUTE, minute)
      set(Calendar.SECOND, 0)
      set(Calendar.MILLISECOND, 0)
    }

    for (offset in 0..7) {
      val probe = (candidate.clone() as Calendar).apply {
        add(Calendar.DAY_OF_YEAR, offset)
      }
      if (probe.timeInMillis <= now.timeInMillis) continue
      // JS Date/Calendar day mapping: Calendar.SUNDAY=1 .. SATURDAY=7 -> 0..6
      val dow0 = probe.get(Calendar.DAY_OF_WEEK) - 1
      if (allowedDays.isEmpty() || allowedDays.contains(dow0)) {
        return probe.timeInMillis
      }
    }
    candidate.add(Calendar.DAY_OF_YEAR, 1)
    return candidate.timeInMillis
  }

  fun scheduleExact(
    context: Context,
    alarmId: String,
    label: String,
    hour: Int,
    minute: Int,
    daysCsv: String,
    mission: String,
    soundId: String,
    explicitTriggerMillis: Long
  ): Boolean {
    val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    val record = JSONObject().apply {
      put("alarmId", alarmId)
      put("label", label)
      put("hour", hour)
      put("minute", minute)
      put("daysCsv", daysCsv)
      put("mission", mission)
      put("soundId", soundId)
    }
    prefs.edit().putString(alarmId, record.toString()).apply()

    val triggerAt = if (explicitTriggerMillis > System.currentTimeMillis()) {
      explicitTriggerMillis
    } else {
      computeNextTriggerMillis(hour, minute, daysCsv)
    }

    val am = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return false
    val receiverIntent = Intent(context, NinjaAlarmReceiver::class.java).apply {
      putExtra("alarmId", alarmId)
      putExtra("label", label)
      putExtra("mission", mission)
      putExtra("soundId", soundId)
    }
    val pendingIntent = PendingIntent.getBroadcast(
      context,
      alarmId.hashCode(),
      receiverIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    val showIntent = Intent(context, MainActivity::class.java)
    val showPending = PendingIntent.getActivity(
      context,
      alarmId.hashCode() + 1,
      showIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    return try {
      if (canScheduleExact(context)) {
        val info = AlarmManager.AlarmClockInfo(triggerAt, showPending)
        am.setAlarmClock(info, pendingIntent)
      } else {
        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pendingIntent)
      }
      true
    } catch (e: SecurityException) {
      Log.w(TAG, "Exact alarm permission missing, falling back: ${e.message}")
      am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pendingIntent)
      false
    }
  }

  fun cancel(context: Context, alarmId: String) {
    val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    prefs.edit().remove(alarmId).apply()

    val am = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
    val receiverIntent = Intent(context, NinjaAlarmReceiver::class.java)
    val pendingIntent = PendingIntent.getBroadcast(
      context,
      alarmId.hashCode(),
      receiverIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
    am.cancel(pendingIntent)
  }

  fun rescheduleAllPersisted(context: Context) {
    val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    for ((_, value) in prefs.all) {
      val jsonStr = value as? String ?: continue
      try {
        val obj = JSONObject(jsonStr)
        scheduleExact(
          context = context,
          alarmId = obj.getString("alarmId"),
          label = obj.optString("label", "Ninja Alarm"),
          hour = obj.getInt("hour"),
          minute = obj.getInt("minute"),
          daysCsv = obj.optString("daysCsv", ""),
          mission = obj.optString("mission", "math"),
          soundId = obj.optString("soundId", "zen_bell"),
          explicitTriggerMillis = 0L
        )
      } catch (e: Exception) {
        Log.e(TAG, "Failed to reschedule alarm entry: ${e.message}")
      }
    }
  }
}

class NinjaAlarmModule(private val reactCtx: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactCtx) {

  override fun getName(): String = "NinjaAlarmModule"

  @ReactMethod
  fun canScheduleExactAlarms(promise: Promise) {
    promise.resolve(NinjaAlarmSchedulerHelper.canScheduleExact(reactCtx))
  }

  @ReactMethod
  fun openExactAlarmSettings() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      val intent = Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM).apply {
        data = android.net.Uri.parse("package:${reactCtx.packageName}")
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      reactCtx.startActivity(intent)
    }
  }

  @ReactMethod
  fun scheduleNativeAlarm(
    alarmId: String,
    label: String,
    hour: Int,
    minute: Int,
    daysCsv: String,
    mission: String,
    soundId: String,
    triggerAtMillis: Double,
    promise: Promise
  ) {
    val ok = NinjaAlarmSchedulerHelper.scheduleExact(
      context = reactCtx.applicationContext,
      alarmId = alarmId,
      label = label,
      hour = hour,
      minute = minute,
      daysCsv = daysCsv,
      mission = mission,
      soundId = soundId,
      explicitTriggerMillis = triggerAtMillis.toLong()
    )
    promise.resolve(ok)
  }

  @ReactMethod
  fun cancelNativeAlarm(alarmId: String, promise: Promise) {
    NinjaAlarmSchedulerHelper.cancel(reactCtx.applicationContext, alarmId)
    promise.resolve(true)
  }

  @ReactMethod
  fun startAlarmSound(soundId: String) {
    NinjaAlarmAudioService.start(reactCtx.applicationContext, soundId)
  }

  @ReactMethod
  fun stopAlarmSound() {
    NinjaAlarmAudioService.stop(reactCtx.applicationContext)
  }
}

