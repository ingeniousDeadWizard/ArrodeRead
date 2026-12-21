package com.arroderead

import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.util.Base64
import com.arroderead.BookDatabase.BookRow
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReadableArray
import java.util.concurrent.Executor
import java.util.concurrent.Executors

class BookCatalogModule(private val context: ReactApplicationContext) : NativeBookCatalogSpec(context) {
  private val scanner = BookScanner(context)
  private val database = BookDatabase(context)
  private val worker = Executors.newSingleThreadExecutor()
  private val reader = Executors.newSingleThreadExecutor()
  private val pdfPreviews = BookPdfPreviews(context)
  private val bookReader = BookReader(context, pdfPreviews)
  private val thumbnails = BookThumbnails(context.cacheDir)

  private fun runTask(promise: Promise, executor: Executor = worker, operation: () -> Any?) {
    executor.execute {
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
    // Serialize cleanup with thumbnail writes so a new cover cannot be deleted
    // between writing its JPEG and saving the reference in SQLite.
    reader.execute {
      try {
        thumbnails.removeUnused(database.coverNames())
      } catch (_: Exception) {
        // Cache maintenance can wait for the next successful scan.
      }
    }
    null
  }

  private fun readableUris(): (BookRow) -> String? {
    val canScan = scanner.access() == "granted"
    val grants = context.contentResolver.persistedUriPermissions
        .filter { it.isReadPermission }.map { it.uri.toString() }.toSet()
    return { book ->
      book.picked?.takeIf { it in grants } ?: book.scanned?.takeIf { canScan }
    }
  }

  private fun metadata(title: String?, author: String?, coverUri: String?) =
      Arguments.createMap().apply {
        title?.let { putString("title", it) }
        author?.let { putString("author", it) }
        coverUri?.let { putString("coverUri", it) }
      }

  override fun documents(scan: Boolean, promise: Promise) = runTask(promise) {
    if (scan) database.refresh(scanner, scanner.defaults)
    database.backfillPicked(scanner)
    val readableUri = readableUris()
    val result = Arguments.createArray()
    database.list().use { rows ->
      while (rows.moveToNext()) {
        val book = BookRow(rows)
        val readable = readableUri(book)
        if (readable == null && !book.selected && book.picked == null) continue
        val coverUri = thumbnails.uri(book.coverName)
        result.pushMap(metadata(book.title ?: book.fileTitle, book.author, coverUri).apply {
          putString("id", book.id)
          putString("uri", readable ?: book.picked ?: book.id)
          putString("fileTitle", book.fileTitle)
          putBoolean("needsMetadata", book.needsMetadata(coverUri))
          putString("format", book.format)
          putBoolean("inLibrary", book.selected)
          putBoolean("favorite", book.favorite)
          putString("readingStatus", book.status)
          book.folder?.let { putString("folder", it) }
          book.bytes?.let { putDouble("fileSize", it) }
          putDouble("fileAddedAt", book.fileAdded)
          putDouble("addedAt", book.addedAt)
          putDouble("openedAt", book.openedAt)
          putDouble("readSeconds", book.seconds)
          putDouble("progress", book.progress)
          book.position?.let { putString("position", it) }
          putBoolean("available", readable != null)
        })
      }
    }
    result
  }

  override fun readMetadata(id: String, promise: Promise) = runTask(promise, reader) {
    val book = database.list(id).use { row ->
      check(row.moveToFirst())
      BookRow(row)
    }
    val cached = thumbnails.uri(book.coverName)
    if (!book.needsMetadata(cached)) return@runTask metadata(book.title, book.author, cached)
    val readableUri = readableUris()
    val uri = Uri.parse(checkNotNull(readableUri(book)))
    fun open() = checkNotNull(context.contentResolver.openInputStream(uri))
    val details = when (book.format) {
      "EPUB" -> BookEpub(::open).read()
      "FB2", "FB2.ZIP" -> open().use { input ->
        BookFb2 { Base64.decode(it, Base64.DEFAULT) }.read(input, book.format == "FB2.ZIP")
      }
      "PDF" -> BookDetails(null, null, null)
      else -> error("No metadata reader for this format")
    }
    val cover = if (book.format == "PDF") {
      thumbnails.write(book.selected) { file -> pdfPreviews.render(uri, file, book.selected) != null }
    } else {
      details.image?.let { thumbnails.save(it, book.selected) }
    }
    // Keep the existing thumbnail usable when the original cannot be read again.
    if (cover == null && cached != null) return@runTask metadata(book.title, book.author, cached)
    try {
      check(database.saveMetadata(id, book.version, details, cover?.name))
    } catch (error: Exception) {
      cover?.delete()
      throw error
    }
    metadata(details.title, details.author, thumbnails.uri(cover?.name))
  }

  override fun addFile(uri: String, bookmark: String, title: String, format: String, promise: Promise) =
      runTask(promise) {
        require(format in scanner.supported)
        val picked = Uri.parse(uri)
        database.addFile(scanner.keyFor(picked), uri, bookmark, title, format, scanner.pickedInfo(picked))
        null
      }

  override fun setInLibrary(id: String, selected: Boolean, promise: Promise) = runTask(promise) {
    database.setInLibrary(id, selected)
    null
  }

  override fun updateBooks(changes: ReadableArray, promise: Promise) = runTask(promise) {
    database.updateBooks((0 until changes.size()).map { index ->
      val row = checkNotNull(changes.getMap(index))
      BookDatabase.Change(checkNotNull(row.getString("id")), row.getBoolean("inLibrary"),
          row.getBoolean("favorite"), checkNotNull(row.getString("readingStatus")))
    })
    null
  }

  override fun shelves(promise: Promise) = runTask(promise) {
    Arguments.createArray().apply {
      database.shelves().forEach { shelf ->
        pushMap(Arguments.createMap().apply {
          putDouble("id", shelf.id.toDouble())
          putString("name", shelf.name)
          putArray("bookIds", Arguments.createArray().apply { shelf.ids.forEach { pushString(it) } })
        })
      }
    }
  }

  override fun saveShelf(id: Double, name: String, bookIds: ReadableArray, promise: Promise) =
      runTask(promise) {
        val ids = (0 until bookIds.size()).map { checkNotNull(bookIds.getString(it)) }
        database.saveShelf(id.toLong(), name, ids).toDouble()
      }

  override fun deleteShelf(id: Double, promise: Promise) = runTask(promise) {
    database.deleteShelf(id.toLong())
    null
  }

  private fun source(id: String): Pair<BookRow, Uri> {
    val row = database.list(id).use {
      check(it.moveToFirst())
      BookRow(it)
    }
    val uri = Uri.parse(checkNotNull(readableUris()(row)))
    return row to uri
  }

  override fun readPdfDetail(id: String, index: Double, promise: Promise) = runTask(promise, reader) {
    val (row, uri) = source(id)
    require(row.format == "PDF" && index >= 0)
    bookReader.detail(uri, row.version, index.toInt())
  }

  override fun selectPdf(id: String, index: Double, x1: Double, y1: Double, x2: Double,
      y2: Double, promise: Promise) = runTask(promise, reader) {
    val (row, uri) = source(id)
    require(row.format == "PDF" && index >= 0)
    val points = doubleArrayOf(x1, y1, x2, y2)
    require(points.all { it in 0.0..1.0 })
    checkNotNull(pdfPreviews.render(uri, null, true, index.toInt(), points, row.version)).text.orEmpty()
  }

  private fun section(id: String, index: Double, textOnly: Boolean): com.facebook.react.bridge.WritableMap {
    val (row, uri) = source(id)
    return bookReader.read(row, uri, index.toInt(), textOnly)
  }

  override fun readSection(id: String, index: Double, promise: Promise) = runTask(promise, reader) {
    section(id, index, false)
  }

  override fun readText(id: String, index: Double, promise: Promise) = runTask(promise, reader) {
    section(id, index, true).getString("text").orEmpty()
  }

  override fun saveReading(id: String, position: String, progress: Double, seconds: Double,
      promise: Promise) = runTask(promise) {
    database.saveReading(id, position, progress, seconds)
    null
  }

  override fun invalidate() {
    // Close SQLite only after both executors have drained.
    worker.execute {
      reader.execute {
        pdfPreviews.close()
        database.close()
      }
      reader.shutdown()
    }
    worker.shutdown()
    super.invalidate()
  }

  companion object {
    const val NAME = "NativeBookCatalog"
  }
}
