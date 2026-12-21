package com.arroderead

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.ServiceConnection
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

  // Called by the serial metadata worker. Reuse one process across a batch,
  // then unbind after a short idle period.
  data class Result(val count: Int, val ratio: Double, val text: String?)

  fun render(uri: Uri, destination: File?, library: Boolean, page: Int? = null,
      selection: DoubleArray? = null): Result? {
    val service = acquire()
    try {
      val renderer = service.ready.get(8, TimeUnit.SECONDS)
      val result = CompletableFuture<Result?>()
      val reply = Messenger(Handler(Looper.getMainLooper()) { message ->
        result.complete(if (message.arg1 > 0) Result(message.arg1, message.data.getDouble("ratio"), message.data.getString("text")) else null)
        true
      })
      checkNotNull(context.contentResolver.openFileDescriptor(uri, "r")).use { file ->
        destination?.let { ParcelFileDescriptor.open(it, ParcelFileDescriptor.MODE_WRITE_ONLY) }.use { output ->
          val request = Message.obtain(null, 1, file)
          request.arg1 = page ?: 0
          request.data.putBoolean("extract", page != null && page >= 0 && selection == null && destination == null)
          if (selection != null) request.data.putDoubleArray("selection", selection)
          request.data.putBoolean("reading", page != null)
          request.data.putParcelable("output", output)
          request.data.putBoolean("library", library)
          request.replyTo = reply
          renderer.send(request)
        }
      }
      return result.get(10, TimeUnit.SECONDS)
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
