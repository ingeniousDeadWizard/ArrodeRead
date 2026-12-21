package com.arroderead

import android.graphics.BitmapFactory
import android.net.Uri
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.WritableArray
import java.io.File

// Each decoder owns its cache. A library scan must never evict a picture
// while a chapter still references it. Only local cache URIs cross the bridge.
internal class BookIllustrations(directory: File) {
  private val pictures = BookThumbnails(directory)
  private val ratios = mutableMapOf<String, Double>()

  fun reset() {
    pictures.removeUnused(emptySet())
    ratios.clear()
  }

  fun save(bytes: ByteArray): String? {
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
    if (bounds.outHeight <= 0 || bounds.outWidth <= 0) return null
    val file = pictures.save(bytes, true) ?: return null
    val uri = Uri.fromFile(file).toString()
    ratios[uri] = bounds.outWidth.toDouble() / bounds.outHeight
    return uri
  }

  fun push(array: WritableArray, range: BookRange) {
    array.pushMap(Arguments.createMap().apply {
      putInt("start", range.start)
      putInt("end", range.end)
      putString("kind", range.kind)
      range.value?.let { value ->
        putString("value", value)
        ratios[value]?.let { putDouble("aspectRatio", it) }
      }
    })
  }
}
