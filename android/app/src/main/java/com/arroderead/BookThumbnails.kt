package com.arroderead

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import java.io.File
import kotlin.math.roundToInt

internal class BookThumbnails(cacheDir: File) {
  private val directory = File(cacheDir, "covers")

  companion object {
    const val LIBRARY_EDGE = 1440
    private const val LIBRARY_PREFIX = "cover-library-v1-"

    fun needsUpgrade(name: String?) = name != null && !name.startsWith(LIBRARY_PREFIX)
  }

  fun uri(name: String?): String? {
    val file = name?.let { File(directory, it) } ?: return null
    return if (file.isFile) Uri.fromFile(file).toString() else null
  }

  fun removeUnused(retained: Set<String>) {
    directory.listFiles()?.forEach { file ->
      if (file.name.startsWith("cover-") && file.name !in retained) file.delete()
    }
  }

  // A fresh name also prevents the image loader from reusing a smaller cached bitmap.
  fun write(library: Boolean, suffix: String = ".jpg", render: (File) -> Boolean): File? {
    directory.mkdirs()
    val prefix = if (library) LIBRARY_PREFIX else "cover-"
    val file = File.createTempFile(prefix, suffix, directory)
    var complete = false
    try {
      complete = render(file) && file.length() > 0
      return if (complete) file else null
    } finally {
      if (!complete) file.delete()
    }
  }

  fun save(bytes: ByteArray, library: Boolean): File? {
    val options = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeByteArray(bytes, 0, bytes.size, options)
    val longest = maxOf(options.outWidth, options.outHeight)
    if (longest !in 1..32768) return null

    // Preserve the original encoded artwork when it already fits the Library cache.
    val suffix = when (options.outMimeType) {
      "image/jpeg" -> ".jpg"
      "image/png" -> ".png"
      else -> null
    }
    if (library && suffix != null && longest <= LIBRARY_EDGE && bytes.size <= 2 * 1024 * 1024) {
      return write(true, suffix) { file ->
        file.writeBytes(bytes)
        true
      }
    }

    // Decode above the target size, then filter down once. Never enlarge a small original.
    val edge = if (library) LIBRARY_EDGE else 480
    options.inJustDecodeBounds = false
    options.inSampleSize = 1
    while (longest / (options.inSampleSize * 2) >= edge) options.inSampleSize *= 2
    val image = BitmapFactory.decodeByteArray(bytes, 0, bytes.size, options) ?: return null
    try {
      val scale = minOf(1.0, edge.toDouble() / maxOf(image.width, image.height))
      val width = (image.width * scale).roundToInt().coerceAtLeast(1)
      val height = (image.height * scale).roundToInt().coerceAtLeast(1)
      val scaled = Bitmap.createScaledBitmap(image, width, height, true)
      try {
        return write(library) { file ->
          file.outputStream().use {
            scaled.compress(Bitmap.CompressFormat.JPEG, if (library) 95 else 85, it)
          }
        }
      } finally {
        if (scaled !== image) scaled.recycle()
      }
    } finally {
      image.recycle()
    }
  }
}
