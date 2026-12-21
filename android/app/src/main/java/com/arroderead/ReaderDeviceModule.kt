package com.arroderead

import android.content.ActivityNotFoundException
import android.widget.TextView
import com.facebook.react.bridge.Arguments
import com.facebook.react.uimanager.UIManagerHelper
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Intent
import android.content.pm.ActivityInfo
import android.graphics.Typeface
import android.net.Uri
import android.os.BatteryManager
import android.view.WindowManager
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.common.assets.ReactFontManager
import java.io.File
import java.util.concurrent.Executors

class ReaderDeviceModule(private val app: ReactApplicationContext) : NativeReaderDeviceSpec(app) {
  private val fonts = Executors.newSingleThreadExecutor()

  private var selection = java.lang.ref.WeakReference<android.view.ActionMode>(null)

  override fun dismissSelection() {
    app.runOnUiQueueThread { selection.get()?.finish() }
  }

  override fun bindSelection(tag: Double, bookId: String, index: Double, start: Double) {
    app.runOnUiQueueThread {
      // A chapter can leave the scrolling window before this UI task runs.
      val id = tag.toInt()
      val text = runCatching {
        UIManagerHelper.getUIManagerForReactTag(app, id)?.resolveView(id) as? TextView
      }.getOrNull() ?: return@runOnUiQueueThread
      text.customSelectionActionModeCallback = ReaderSelection(text) { mode, offset, value, anchor ->
        if (value.isEmpty() && mode !== selection.get()) return@ReaderSelection
        if (value.isNotEmpty()) selection = java.lang.ref.WeakReference(mode)
        if (text.id == id && app.hasActiveReactInstance()) {
          emitOnSelection(Arguments.createMap().apply {
            putString("bookId", bookId)
            putDouble("index", index)
            putDouble("start", start + offset)
            putString("text", value)
            putString("action", if (value.isEmpty()) "Dismiss" else "Select")
            putDouble("anchor", anchor)
          })
        }
      }
    }
  }

  override fun translate(text: String, promise: Promise) {
    val google = "com.google.android.apps.translate"
    val selected = text.take(16000)
    val process = Intent(Intent.ACTION_PROCESS_TEXT).apply {
      type = "text/plain"
      putExtra(Intent.EXTRA_PROCESS_TEXT, selected)
      putExtra(Intent.EXTRA_PROCESS_TEXT_READONLY, true)
      setPackage(google)
    }
    val translate = Intent("android.intent.action.TRANSLATE").putExtra(Intent.EXTRA_TEXT, selected)
    try {
      val activity = checkNotNull(app.currentActivity)
      for (intent in listOf(process, Intent(translate).setPackage(google), translate)) {
        try {
          activity.startActivity(intent)
          promise.resolve(null)
          return
        } catch (_: ActivityNotFoundException) {
          // Try another installed translation handler.
        }
      }
      promise.reject("TRANSLATE", "No translator available")
    } catch (error: Exception) {
      promise.reject("TRANSLATE", error)
    }
  }

  override fun display(active: Boolean, immersive: Boolean, keepAwake: Boolean,
      brightness: Double, orientation: String, promise: Promise) {
    if (!active) PdfBitmaps.clear()
    app.runOnUiQueueThread {
      try {
        val activity = checkNotNull(app.currentActivity)
        val window = activity.window
        val bars = WindowCompat.getInsetsController(window, window.decorView)
        if (active && immersive) {
          bars.systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
          bars.hide(WindowInsetsCompat.Type.systemBars())
        } else {
          bars.show(WindowInsetsCompat.Type.systemBars())
          bars.systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_DEFAULT
        }
        val flag = WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
        if (active && keepAwake) window.addFlags(flag) else window.clearFlags(flag)
        window.attributes = window.attributes.apply {
          screenBrightness = if (!active || brightness < 0) -1f else brightness.toFloat().coerceIn(0.05f, 1f)
        }
        activity.requestedOrientation = when (if (active) orientation else "auto") {
          "portrait" -> ActivityInfo.SCREEN_ORIENTATION_SENSOR_PORTRAIT
          "landscape" -> ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
          else -> ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
        }
        promise.resolve(null)
      } catch (error: Exception) {
        promise.reject("DISPLAY", error)
      }
    }
  }

  override fun battery(promise: Promise) {
    val percent = app.getSystemService(BatteryManager::class.java)
        ?.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY) ?: -1
    promise.resolve(if (percent in 0..100) percent.toDouble() else -1.0)
  }

  override fun copy(text: String, promise: Promise) {
    try {
      checkNotNull(app.getSystemService(ClipboardManager::class.java))
          .setPrimaryClip(ClipData.newPlainText("ArrodeRead", text.take(32000)))
      promise.resolve(null)
    } catch (error: Exception) {
      promise.reject("COPY", error)
    }
  }

  override fun lookup(text: String, promise: Promise) {
    try {
      val lookup = Intent(Intent.ACTION_PROCESS_TEXT).apply {
        type = "text/plain"
        putExtra(Intent.EXTRA_PROCESS_TEXT, text.trim().take(512))
        putExtra(Intent.EXTRA_PROCESS_TEXT_READONLY, true)
      }
      checkNotNull(app.currentActivity).startActivity(Intent.createChooser(lookup, "Look up with"))
      promise.resolve(null)
    } catch (error: Exception) {
      promise.reject("LOOKUP", error)
    }
  }

  // Android's picker grants access to the selected file. Keep only one font locally.
  override fun font(uri: String, promise: Promise) {
    fonts.execute {
      val saved = File(app.filesDir, "reader-font")
      val temp = File(app.filesDir, "reader-font.tmp")
      try {
        if (uri.isNotEmpty()) {
          val source = Uri.parse(uri)
          require(source.scheme == "content")
          checkNotNull(app.contentResolver.openInputStream(source)).use { input ->
            temp.outputStream().use { output ->
              val buffer = ByteArray(16384)
              var total = 0
              while (true) {
                val n = input.read(buffer)
                if (n < 0) break
                total += n
                require(total <= 16 * 1024 * 1024)
                output.write(buffer, 0, n)
              }
            }
          }
          val signature = java.io.DataInputStream(temp.inputStream()).use { it.readInt() }
          require(signature == 0x00010000 || signature == 0x4f54544f)
          Typeface.createFromFile(temp)
          check(temp.renameTo(saved))
        }
        val family = "ArrodeCustom" + saved.lastModified()
        ReactFontManager.getInstance().addCustomFont(family, Typeface.createFromFile(saved))
        promise.resolve(family)
      } catch (error: Exception) {
        promise.reject("FONT", error)
      } finally {
        temp.delete()
      }
    }
  }

  override fun invalidate() {
    fonts.shutdown()
    super.invalidate()
  }
}
