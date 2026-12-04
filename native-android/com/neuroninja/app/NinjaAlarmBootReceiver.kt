package com.neuroninja.app

import android.app.AlarmManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Log

class NinjaAlarmBootReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val action = intent.action ?: return
    if (
      action == Intent.ACTION_BOOT_COMPLETED ||
      action == Intent.ACTION_TIME_CHANGED ||
      action == Intent.ACTION_TIMEZONE_CHANGED ||
      action == AlarmManager.ACTION_SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED
    ) {
      Log.d(TAG, "Rescheduling persisted alarms due to $action")
      NinjaAlarmSchedulerHelper.rescheduleAllPersisted(context.applicationContext)
    }
  }

  companion object {
    private const val TAG = "NinjaAlarmBootReceiver"
  }
}

