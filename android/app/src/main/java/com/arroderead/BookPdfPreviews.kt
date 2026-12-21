package com.arroderead

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.ServiceConnection
import android.graphics.Bitmap
import android.net.Uri
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.Message
import android.os.Messenger
import android.os.ParcelFileDescriptor
import java.io.File
import java.util.concurrent.CompletableFuture
import java.util.concurrent.TimeUnit

internal class BookPdfPreviews(private val context: Context) {
  private val main = Handler(Looper.getMainLooper())
  private var connection: Connection? = null
  private val release = Runnable { close() }
  // Only the serial reader executor changes this key. The isolated process
  // gets an opaque token, never the document URI or storage permissions.
  private var document: Pair<Uri, String>? = null
  private var token = ""

  data class Result(val count: Int, val ratio: Double, val text: String?, val token: String? = null)

  fun render(uri: Uri, destination: File?, library: Boolean, page: Int? = null,
      selection: DoubleArray? = null, version: String? = null, detail: Boolean = false,
      memory: Boolean = false): Result? {
    val service = acquire()
    try {
      val renderer = service.ready.get(8, TimeUnit.SECONDS)
      val result = CompletableFuture<Message>()
      val reply = Messenger(Handler(Looper.getMainLooper()) { message ->
        // Android recycles the original message after this callback. Read the
        // shared bitmap on the reader worker, without blocking the UI thread.
        result.complete(Message.obtain(message))
        true
      })
      checkNotNull(context.contentResolver.openFileDescriptor(uri, "r")).use { file ->
        destination?.let { ParcelFileDescriptor.open(it, ParcelFileDescriptor.MODE_WRITE_ONLY) }.use { output ->
          val request = Message.obtain(null, 1, file)
          request.arg1 = page ?: 0
          request.data.putBoolean("memory", memory)
          request.data.putBoolean("extract", !memory && page != null && page >= 0 && selection == null && destination == null)
          if (selection != null) request.data.putDoubleArray("selection", selection)
          if (version != null) {
            val key = uri to version
            if (key != document) {
              document = key
              token = java.util.UUID.randomUUID().toString()
            }
            request.data.putString("document", token)
          }
          if (page != null) {
            request.data.putInt("screenWidth", context.resources.displayMetrics.widthPixels)
            request.data.putBoolean("detail", detail)
          }
          request.data.putParcelable("output", output)
          request.data.putBoolean("library", library)
          request.replyTo = reply
          renderer.send(request)
        }
      }
      val response = result.get(10, TimeUnit.SECONDS)
      if (response.arg1 <= 0) return null
      val data = response.data
      val token = if (memory) {
        @Suppress("DEPRECATION")
        val bitmap = data.getParcelable<Bitmap>("page") ?: return null
        require(bitmap.width in 1..3000 && bitmap.height in 1..3000)
        PdfBitmaps.store(bitmap)
      } else null
      return Result(response.arg1, data.getDouble("ratio"), data.getString("text"), token)
    } catch (error: Exception) {
      close()
      throw error
    } finally {
      main.postDelayed(release, 5000)
    }
  }

  @Synchronized private fun acquire(): Connection {
    main.removeCallbacks(release)
    connection?.let { return it }
    val service = Connection()
    val intent = Intent(context, BookPdfService::class.java)
    check(context.bindService(intent, service, Context.BIND_AUTO_CREATE))
    connection = service
    return service
  }

  @Synchronized fun close() {
    main.removeCallbacks(release)
    connection?.let { context.unbindService(it) }
    connection = null
  }

  private class Connection : ServiceConnection {
    val ready = CompletableFuture<Messenger>()

    override fun onServiceConnected(name: ComponentName, binder: IBinder) {
      ready.complete(Messenger(binder))
    }

    override fun onServiceDisconnected(name: ComponentName) {
      ready.completeExceptionally(IllegalStateException("Preview service disconnected"))
    }
  }
}
