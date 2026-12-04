package expo.modules.appblocker

import android.content.Context
import android.content.SharedPreferences
import android.util.Log
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

data class SuppressedNotificationItem(
  val id: String,
  val packageName: String,
  val appName: String,
  val title: String,
  val body: String,
  val subText: String,
  val postTime: Long,
  val formattedTime: String
) {
  fun toMap(): Map<String, Any> = mapOf(
    "id" to id,
    "packageName" to packageName,
    "appName" to appName,
    "title" to title,
    "body" to body,
    "subText" to subText,
    "postTime" to postTime,
    "formattedTime" to formattedTime
  )
}

object SuppressedNotificationStore {
  private const val TAG = "SuppressedNotifStore"
  private const val PREFS_NAME = "neuroninja_suppressed_notifications"
  private const val KEY_ITEMS = "stored_suppressed_items"
  private const val MAX_ITEMS = 300

  private fun getPrefs(context: Context): SharedPreferences =
    context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

  @Synchronized
  fun addNotification(
    context: Context,
    id: String,
    packageName: String,
    appName: String,
    title: String,
    body: String,
    subText: String,
    postTime: Long
  ) {
    try {
      val prefs = getPrefs(context)
      val raw = prefs.getString(KEY_ITEMS, "[]") ?: "[]"
      val array = JSONArray(raw)

      val sdf = SimpleDateFormat("h:mm a", Locale.getDefault())
      val formattedTime = sdf.format(Date(postTime))

      val cleanTitle = title.trim()
      val cleanBody = body.trim()
      val contentSignature = "$packageName:::$cleanTitle:::$cleanBody"

      val obj = JSONObject().apply {
        put("id", id)
        put("packageName", packageName)
        put("appName", appName)
        put("title", cleanTitle)
        put("body", cleanBody)
        put("subText", subText)
        put("postTime", postTime)
        put("formattedTime", formattedTime)
      }

      // Deduplicate: remove any existing items with matching ID or matching content signature
      val newArray = JSONArray()
      newArray.put(obj)
      val seenSignatures = mutableSetOf(contentSignature)
      val seenIds = mutableSetOf(id)

      for (i in 0 until array.length()) {
        if (newArray.length() >= MAX_ITEMS) break
        val existing = array.getJSONObject(i)
        val existingId = existing.optString("id")
        val existingPkg = existing.optString("packageName")
        val existingTitle = existing.optString("title").trim()
        val existingBody = existing.optString("body").trim()
        val existingSig = "$existingPkg:::$existingTitle:::$existingBody"

        if (existingId in seenIds || existingSig in seenSignatures) {
          continue
        }
        seenIds.add(existingId)
        seenSignatures.add(existingSig)
        newArray.put(existing)
      }

      prefs.edit().putString(KEY_ITEMS, newArray.toString()).apply()
      Log.d(TAG, "Added deduplicated notification from $appName: $cleanTitle")
    } catch (e: Exception) {
      Log.e(TAG, "Failed to add suppressed notification: ${e.message}")
    }
  }

  @Synchronized
  fun getNotifications(context: Context): List<SuppressedNotificationItem> {
    val map = LinkedHashMap<String, SuppressedNotificationItem>()
    try {
      val prefs = getPrefs(context)
      val raw = prefs.getString(KEY_ITEMS, "[]") ?: "[]"
      val array = JSONArray(raw)

      for (i in 0 until array.length()) {
        val o = array.getJSONObject(i)
        val id = o.optString("id")
        val pkg = o.optString("packageName")
        val title = o.optString("title").trim()
        val body = o.optString("body").trim()
        val postTime = o.optLong("postTime")
        val sig = "$pkg:::$title:::$body"

        val item = SuppressedNotificationItem(
          id = id,
          packageName = pkg,
          appName = o.optString("appName"),
          title = title,
          body = body,
          subText = o.optString("subText"),
          postTime = postTime,
          formattedTime = o.optString("formattedTime")
        )

        // Keep the latest if signature already exists
        val existing = map[sig]
        if (existing == null || postTime > existing.postTime) {
          map[sig] = item
        }
      }
    } catch (e: Exception) {
      Log.e(TAG, "Failed to get suppressed notifications: ${e.message}")
    }
    return map.values.toList().sortedByDescending { it.postTime }
  }

  @Synchronized
  fun removeNotification(context: Context, id: String): Boolean {
    try {
      val prefs = getPrefs(context)
      val raw = prefs.getString(KEY_ITEMS, "[]") ?: "[]"
      val array = JSONArray(raw)
      val newArray = JSONArray()

      for (i in 0 until array.length()) {
        val o = array.getJSONObject(i)
        if (o.optString("id") != id) {
          newArray.put(o)
        }
      }

      prefs.edit().putString(KEY_ITEMS, newArray.toString()).apply()
      return true
    } catch (e: Exception) {
      Log.e(TAG, "Failed to remove notification $id: ${e.message}")
      return false
    }
  }

  @Synchronized
  fun clearAll(context: Context): Boolean {
    try {
      getPrefs(context).edit().remove(KEY_ITEMS).apply()
      return true
    } catch (e: Exception) {
      Log.e(TAG, "Failed to clear suppressed notifications: ${e.message}")
      return false
    }
  }
}
