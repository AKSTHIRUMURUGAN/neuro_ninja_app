package expo.modules.appblocker

object AppForegroundTracker {
  @Volatile
  var isMainActivityResumed: Boolean = false
}
