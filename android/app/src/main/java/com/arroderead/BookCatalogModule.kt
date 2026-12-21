package com.arroderead

import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReadableArray
import java.util.concurrent.Executors

class BookCatalogModule(private val context: ReactApplicationContext) : NativeBookCatalogSpec(context) {
  private val scanner = BookScanner(context)
  private val database = BookDatabase(context)
  private val worker = Executors.newSingleThreadExecutor()

  private fun runTask(promise: Promise, operation: () -> Any?) {
    worker.execute {
      try {
        promise.resolve(operation())
      } catch (error: Exception) {
        promise.reject("CATALOG_ERROR", "Could not complete the catalog operation", error)
      }
    }
  }

  override fun access(promise: Promise) = runTask(promise) { scanner.access() }

  override fun openAccessSettings(promise: Promise) = runTask(promise) {
    check(Build.VERSION.SDK_INT >= 30 && scanner.access() == "settings")
    val intent = Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION,
        Uri.parse("package:${context.packageName}"))
    context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    null
  }

  override fun scanFormats(formats: ReadableArray, promise: Promise) = runTask(promise) {
    val enabled = (0 until formats.size()).map { requireNotNull(formats.getString(it)) }.toSet()
    database.refresh(scanner, enabled)
    null
  }

  override fun documents(scan: Boolean, promise: Promise) = runTask(promise) {
    if (scan) database.refresh(scanner, scanner.defaults)
    val canScan = scanner.access() == "granted"
    val grants = context.contentResolver.persistedUriPermissions
        .filter { it.isReadPermission }.map { it.uri.toString() }.toSet()
    val result = Arguments.createArray()
    database.list().use { rows ->
      while (rows.moveToNext()) {
        val picked = rows.getString(1)
        val scanned = rows.getString(2)
        val selected = rows.getInt(5) != 0
        val readable = picked?.takeIf { it in grants } ?: scanned?.takeIf { canScan }
        if (readable == null && !selected && picked == null) continue
        result.pushMap(Arguments.createMap().apply {
          putString("id", rows.getString(0))
          putString("uri", readable ?: picked ?: rows.getString(0))
          putString("title", rows.getString(3))
          putString("format", rows.getString(4))
          putBoolean("inLibrary", selected)
          putBoolean("available", readable != null)
        })
      }
    }
    result
  }

  override fun addFile(uri: String, bookmark: String, title: String, format: String, promise: Promise) =
      runTask(promise) {
        require(format in scanner.supported)
        database.addFile(scanner.keyFor(Uri.parse(uri)), uri, bookmark, title, format)
        null
      }

  override fun setInLibrary(id: String, selected: Boolean, promise: Promise) = runTask(promise) {
    database.setInLibrary(id, selected)
    null
  }

  override fun invalidate() {
    worker.execute { database.close() }
    worker.shutdown()
    super.invalidate()
  }

  companion object {
    const val NAME = "NativeBookCatalog"
  }
}
