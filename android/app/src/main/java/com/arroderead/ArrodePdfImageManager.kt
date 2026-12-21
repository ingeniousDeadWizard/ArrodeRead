package com.arroderead

import android.graphics.Bitmap
import android.util.LruCache
import android.widget.ImageView
import com.facebook.react.bridge.Arguments
import com.facebook.react.module.annotations.ReactModule
import com.facebook.react.uimanager.SimpleViewManager
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.UIManagerHelper
import com.facebook.react.uimanager.events.Event
import com.facebook.react.viewmanagers.ArrodePdfImageManagerDelegate
import com.facebook.react.viewmanagers.ArrodePdfImageManagerInterface
import java.util.concurrent.atomic.AtomicLong

// Native views retain their own displayed bitmap. Eviction only releases
// the cache reference, so a fast fling can never recycle a visible page.
internal object PdfBitmaps {
  private val sequence = AtomicLong()
  private val budget = (Runtime.getRuntime().maxMemory() / 4)
      .coerceIn(40L shl 20, 96L shl 20).toInt()
  private val pages = object : LruCache<String, Bitmap>(budget) {
    override fun sizeOf(key: String, value: Bitmap) = value.allocationByteCount
  }

  fun store(bitmap: Bitmap): String {
    val token = "arrode-pdf:" + sequence.incrementAndGet()
    bitmap.prepareToDraw()
    pages.put(token, bitmap)
    return token
  }

  fun get(token: String) = pages.get(token)
  fun clear() = pages.evictAll()
}

@ReactModule(name = "ArrodePdfImage")
class ArrodePdfImageManager : SimpleViewManager<ImageView>(), ArrodePdfImageManagerInterface<ImageView> {
  private val manager = ArrodePdfImageManagerDelegate(this)
  override fun getDelegate() = manager
  override fun getName() = "ArrodePdfImage"
  public override fun createViewInstance(context: ThemedReactContext) = ImageView(context).apply {
    scaleType = ImageView.ScaleType.FIT_XY
  }

  override fun setPageToken(view: ImageView, value: String?) {
    val bitmap = value?.let(PdfBitmaps::get)
    view.setImageBitmap(bitmap)
    if (value != null && bitmap == null) {
      val react = view.context as ThemedReactContext
      UIManagerHelper.getEventDispatcher(react)?.dispatchEvent(
          MissingPage(UIManagerHelper.getSurfaceId(react), view.id, value))
    }
  }

  override fun onDropViewInstance(view: ImageView) {
    view.setImageDrawable(null)
    super.onDropViewInstance(view)
  }

  override fun getExportedCustomDirectEventTypeConstants() =
      mutableMapOf("topPageMissing" to mutableMapOf("registrationName" to "onPageMissing"))
}

private class MissingPage(surface: Int, tag: Int, val token: String) : Event<MissingPage>(surface, tag) {
  override fun getEventName() = "topPageMissing"
  override fun canCoalesce() = false
  override fun getEventData() = Arguments.createMap().apply { putString("token", token) }
}
