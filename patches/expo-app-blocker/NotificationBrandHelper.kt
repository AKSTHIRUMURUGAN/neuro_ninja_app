package expo.modules.appblocker

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory

object NotificationBrandHelper {
  @Volatile
  private var cachedLargeLogo: Bitmap? = null

  fun getSmallIconRes(context: Context): Int {
    val iconRes = context.resources.getIdentifier("ic_notification_ninja", "drawable", context.packageName)
    return if (iconRes != 0) iconRes else context.applicationInfo.icon
  }

  fun getLargeLogoBitmap(context: Context): Bitmap? {
    cachedLargeLogo?.let { if (!it.isRecycled) return it }
    return try {
      val colorRes = context.resources.getIdentifier("ic_notification_logo_color", "drawable", context.packageName)
      if (colorRes != 0) {
        BitmapFactory.decodeResource(context.resources, colorRes)?.also { cachedLargeLogo = it }
      } else {
        null
      }
    } catch (_: Exception) {
      null
    }
  }
}
