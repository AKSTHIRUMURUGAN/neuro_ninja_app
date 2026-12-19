package com.neuroninja.app

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.GestureDescription
import android.graphics.Path
import android.graphics.Rect
import android.os.Bundle
import android.view.accessibility.AccessibilityNodeInfo
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import org.json.JSONArray
import org.json.JSONObject

class NinjaScreenAgentBridge(
  private val reactCtx: ReactApplicationContext
) : ReactContextBaseJavaModule(reactCtx) {

  override fun getName(): String = "NinjaScreenAgentBridge"

  private val blockedSubstrings = listOf(
    "phonepe", "paytm", "gpay", "paisa", "bhim", "cred",
    "hdfc", "icici", "sbi.", "axis", "kotak", "bank", "upi",
    "bitwarden", "1password", "keepass", "lastpass", "packageinstaller",
    "permissioncontroller"
  )

  private fun isPackageBlocked(pkg: String): Boolean {
    val lower = pkg.lowercase()
    return blockedSubstrings.any { lower.contains(it) }
  }

  private fun getActiveService(): AccessibilityService? {
    // Connected at runtime when NinjaAccessibilityService exposes static instance
    return ScreenAgentServiceHolder.service
  }

  private val nodeCache = HashMap<Int, AccessibilityNodeInfo>()

  @ReactMethod
  fun dumpScreenTree(promise: Promise) {
    try {
      val svc = getActiveService()
      val root = svc?.rootInActiveWindow
      if (root == null) {
        promise.resolve("""{"packageName":"","timestampMs":${System.currentTimeMillis()},"nodes":[]}""")
        return
      }
      val pkg = root.packageName?.toString() ?: ""
      if (isPackageBlocked(pkg)) {
        promise.resolve("""{"packageName":"$pkg","timestampMs":${System.currentTimeMillis()},"nodes":[]}""")
        return
      }
      nodeCache.clear()
      val arr = JSONArray()
      var counter = 0
      fun walk(node: AccessibilityNodeInfo?) {
        if (node == null || counter >= 120) return
        val rect = Rect()
        node.getBoundsInScreen(rect)
        val txt = if (node.isPassword) "[REDACTED]" else (node.text?.toString() ?: "")
        val desc = node.contentDescription?.toString() ?: ""
        if (node.isClickable || node.isEditable || txt.isNotBlank() || desc.isNotBlank()) {
          val id = counter++
          nodeCache[id] = node
          val obj = JSONObject().apply {
            put("id", id)
            put("pkg", node.packageName?.toString() ?: pkg)
            put("className", node.className?.toString() ?: "")
            put("text", txt.take(120))
            put("desc", desc.take(120))
            put("bounds", JSONArray(listOf(rect.left, rect.top, rect.right, rect.bottom)))
            put("clickable", node.isClickable)
            put("editable", node.isEditable)
            put("isPassword", node.isPassword)
          }
          arr.put(obj)
        }
        for (i in 0 until node.childCount) {
          walk(node.getChild(i))
        }
      }
      walk(root)
      val out = JSONObject().apply {
        put("packageName", pkg)
        put("timestampMs", System.currentTimeMillis())
        put("nodes", arr)
      }
      promise.resolve(out.toString())
    } catch (_: Exception) {
      promise.resolve("""{"packageName":"","timestampMs":${System.currentTimeMillis()},"nodes":[]}""")
    }
  }

  @ReactMethod
  fun openApp(pkg: String, promise: Promise) {
    try {
      if (isPackageBlocked(pkg)) {
        promise.resolve(false)
        return
      }
      val intent = reactCtx.packageManager.getLaunchIntentForPackage(pkg)
      if (intent == null) {
        promise.resolve(false)
        return
      }
      reactCtx.startActivity(intent)
      promise.resolve(true)
    } catch (_: Exception) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun clickNodeById(id: Int, promise: Promise) {
    try {
      val node = nodeCache[id]
      if (node == null || node.isPassword) {
        promise.resolve(false)
        return
      }
      val ok = node.performAction(AccessibilityNodeInfo.ACTION_CLICK)
      promise.resolve(ok)
    } catch (_: Exception) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun typeNodeById(id: Int, text: String, promise: Promise) {
    try {
      val node = nodeCache[id]
      if (node == null || node.isPassword || !node.isEditable) {
        promise.resolve(false)
        return
      }
      val args = Bundle().apply {
        putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, text)
      }
      val ok = node.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args)
      promise.resolve(ok)
    } catch (_: Exception) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun tapAt(x: Double, y: Double, promise: Promise) {
    try {
      val svc = getActiveService() ?: run { promise.resolve(false); return }
      val path = Path().apply { moveTo(x.toFloat(), y.toFloat()) }
      val gesture = GestureDescription.Builder()
        .addStroke(GestureDescription.StrokeDescription(path, 0, 80))
        .build()
      promise.resolve(svc.dispatchGesture(gesture, null, null))
    } catch (_: Exception) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun scrollDirection(dir: String, promise: Promise) {
    try {
      val root = getActiveService()?.rootInActiveWindow ?: run { promise.resolve(false); return }
      val action = if (dir == "up") {
        AccessibilityNodeInfo.ACTION_SCROLL_BACKWARD
      } else {
        AccessibilityNodeInfo.ACTION_SCROLL_FORWARD
      }
      promise.resolve(root.performAction(action))
    } catch (_: Exception) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun globalBack(promise: Promise) {
    promise.resolve(getActiveService()?.performGlobalAction(AccessibilityService.GLOBAL_ACTION_BACK) ?: false)
  }

  @ReactMethod
  fun globalHome(promise: Promise) {
    promise.resolve(getActiveService()?.performGlobalAction(AccessibilityService.GLOBAL_ACTION_HOME) ?: false)
  }
}

object ScreenAgentServiceHolder {
  @Volatile
  var service: AccessibilityService? = null
}
