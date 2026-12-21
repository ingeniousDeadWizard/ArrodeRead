package com.arroderead

import android.app.Service
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.Point
import android.graphics.pdf.models.selection.SelectionBoundary
import org.json.JSONArray
import org.json.JSONObject
import android.graphics.pdf.PdfRenderer
import android.os.Handler
import android.os.HandlerThread
import android.os.IBinder
import android.os.Message
import android.os.Messenger
import android.os.ParcelFileDescriptor
import android.os.RemoteException
import kotlin.math.roundToInt

// The isolated renderer gets a read-only PDF and a write-only cache file.
// Cap the text returned with the page metadata to keep Binder messages small.
class BookPdfService : Service() {
  private val worker = HandlerThread("PdfPreview")
  private lateinit var requests: Messenger

  override fun onCreate() {
    super.onCreate()
    worker.start()
    requests = Messenger(Handler(worker.looper) { request ->
      val file = request.obj as? ParcelFileDescriptor ?: return@Handler true
      val reply = Message.obtain()
      try {
        file.use {
          @Suppress("DEPRECATION")
          val output = request.data.getParcelable<ParcelFileDescriptor>("output")
          output?.let { descriptor -> ParcelFileDescriptor.AutoCloseOutputStream(descriptor) }.use { stream ->
            PdfRenderer(file).use { pdf ->
              if (stream != null) {
                val edge = when {
                  request.data.getBoolean("reading") -> 3000
                  request.data.getBoolean("library") -> BookThumbnails.LIBRARY_EDGE
                  else -> 384
                }
                reply.data.putDouble("ratio", render(pdf, request.arg1, edge, stream))
              }
              if (android.os.Build.VERSION.SDK_INT >= 35 && request.data.getBoolean("extract")) {
                runCatching {
                  pdf.openPage(request.arg1).use { page ->
                    val words = StringBuilder()
                    for (block in page.textContents) {
                      if (words.length >= 96000) break
                      words.append(block.text.take(96000 - words.length)).append('\n')
                    }
                    reply.data.putString("text", words.toString().trim())
                  }
                }
              }
              if (android.os.Build.VERSION.SDK_INT >= 35) {
                request.data.getDoubleArray("selection")?.let { points ->
                  pdf.openPage(request.arg1).use { page ->
                    reply.data.putString("text", select(page, points))
                  }
                }
              }
              reply.arg1 = pdf.pageCount
            }
          }
        }
      } catch (_: Exception) {
        // Encrypted, damaged and non-seekable documents keep their format label.
      }
      try {
        request.replyTo?.send(reply)
      } catch (_: RemoteException) {
        // The app closed while this page was rendering.
      }
      true
    })
  }

  override fun onBind(intent: Intent): IBinder = requests.binder

  override fun onDestroy() {
    worker.quitSafely()
    super.onDestroy()
  }

  // Coordinates are fractions of the original page, independent of zoom and DPI.
  @android.annotation.TargetApi(35)
  private fun select(page: PdfRenderer.Page, points: DoubleArray): String {
    val w = page.width.toDouble()
    val h = page.height.toDouble()
    fun boundary(i: Int) = SelectionBoundary(Point(
        (points[i] * w).roundToInt(), (points[i + 1] * h).roundToInt()))
    // Identical endpoints ask Android for the word directly under the finger.
    val range = page.selectContent(boundary(0), boundary(2)) ?: return ""
    val boxes = JSONArray()
    val text = StringBuilder()
    for (part in range.selectedTextContents) {
      if (text.isNotEmpty()) text.append('\n')
      text.append(part.text)
      require(text.length <= 32000)
      for (rect in part.bounds) {
        require(boxes.length() < 1024)
        boxes.put(JSONArray().put(rect.left / w).put(rect.top / h)
            .put(rect.right / w).put(rect.bottom / h))
      }
    }
    if (text.isBlank() || boxes.length() == 0) return ""
    return JSONObject().put("text", text.toString()).put("boxes", boxes)
        .put("start", range.start.index.coerceAtLeast(0)).toString()
  }

  private fun render(pdf: PdfRenderer, index: Int, edge: Int, output: java.io.OutputStream): Double =
      pdf.openPage(index).use { page ->
        require(page.width > 0 && page.height > 0)
        val scale = edge.toDouble() / maxOf(page.width, page.height)
        val width = (page.width * scale).roundToInt().coerceAtLeast(1)
        val height = (page.height * scale).roundToInt().coerceAtLeast(1)
        val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
        try {
          bitmap.eraseColor(Color.WHITE)
          page.render(bitmap, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
          check(bitmap.compress(Bitmap.CompressFormat.JPEG, if (edge > 384) 95 else 85, output))
          width.toDouble() / height
        } finally {
          bitmap.recycle()
        }
      }
}
