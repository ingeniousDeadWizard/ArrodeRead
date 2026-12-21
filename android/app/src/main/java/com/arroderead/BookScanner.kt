package com.arroderead

import android.Manifest
import android.content.ContentUris
import android.content.Context
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import org.json.JSONObject

class BookScanner(private val context: Context) {
  private val files = MediaStore.Files.getContentUri("external")
  private val registry by lazy {
    context.assets.open("bookFormats.json").bufferedReader().use { JSONObject(it.readText()) }
  }
  val supported by lazy { registry.keys().asSequence().toSet() }
  val defaults by lazy { supported.filter { registry.getJSONObject(it).getBoolean("discover") }.toSet() }

  fun access(): String {
    if (!BuildConfig.DEBUG) return "manual"
    if (Build.VERSION.SDK_INT >= 30) {
      return if (Environment.isExternalStorageManager()) "granted" else "settings"
    }
    val granted = context.checkSelfPermission(Manifest.permission.READ_EXTERNAL_STORAGE) ==
        PackageManager.PERMISSION_GRANTED
    return if (granted) "granted" else "legacy"
  }

  // Where possible, match the document picker's URI to Android's indexed file.
  fun keyFor(uri: Uri): String {
    val media = when {
      uri.authority == MediaStore.AUTHORITY -> uri
      Build.VERSION.SDK_INT >= 29 -> runCatching { MediaStore.getMediaUri(context, uri) }.getOrNull()
      else -> null
    }
    val id = media?.lastPathSegment?.toLongOrNull()
    return if (id != null) ContentUris.withAppendedId(files, id).toString() else uri.toString()
  }

  fun forEachBook(formats: Set<String>, visit: (String, String, String, String) -> Unit) {
    check(access() == "granted")
    if (formats.isEmpty()) return
    require(supported.containsAll(formats))
    val columns = arrayOf(MediaStore.Files.FileColumns._ID, MediaStore.MediaColumns.DISPLAY_NAME,
        MediaStore.MediaColumns.SIZE, MediaStore.MediaColumns.DATE_MODIFIED)
    val suffixes = formats.sortedByDescending { it.length }
    val filter = suffixes.joinToString(" OR ", "(", ") AND _size > 0") { "_display_name LIKE ?" }
    val patterns = suffixes.map { "%.${it.lowercase()}" }.toTypedArray()
    val cursor = context.contentResolver.query(files, columns, filter, patterns, null)
    checkNotNull(cursor).use {
      while (it.moveToNext()) {
        val name = it.getString(1) ?: continue
        val format = suffixes.firstOrNull { suffix -> name.endsWith(".$suffix", ignoreCase = true) } ?: continue
        val uri = ContentUris.withAppendedId(files, it.getLong(0)).toString()
        val version = "${it.getLong(2)}:${it.getLong(3)}:$format"
        visit(uri, name.dropLast(format.length + 1).trim().ifEmpty { format }, format, version)
      }
    }
    check(access() == "granted")
  }
}
