package com.arroderead

import android.content.ContentValues
import android.content.Context
import android.database.Cursor
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper

class BookDatabase(context: Context) : SQLiteOpenHelper(context, "books.db", null, 5) {
  override fun onConfigure(db: SQLiteDatabase) {
    db.setForeignKeyConstraintsEnabled(true)
  }

  private fun createDocuments(db: SQLiteDatabase) {
    db.execSQL("""
      CREATE TABLE documents (
        id TEXT PRIMARY KEY NOT NULL,
        picked_uri TEXT UNIQUE,
        bookmark TEXT,
        scanned_uri TEXT,
        title TEXT NOT NULL,
        format TEXT NOT NULL CHECK (length(format) > 0)
      )
    """)
  }

  private fun addMetadataColumns(db: SQLiteDatabase) {
    db.execSQL("ALTER TABLE documents ADD COLUMN source_version TEXT NOT NULL DEFAULT ''")
    db.execSQL("ALTER TABLE documents ADD COLUMN book_title TEXT")
    db.execSQL("ALTER TABLE documents ADD COLUMN author TEXT")
    db.execSQL("ALTER TABLE documents ADD COLUMN cover_name TEXT")
    db.execSQL("ALTER TABLE documents ADD COLUMN metadata_ready INTEGER NOT NULL DEFAULT 0")
  }

  override fun onCreate(db: SQLiteDatabase) {
    createDocuments(db)
    addMetadataColumns(db)
    addLibraryColumns(db)
    addFileColumns(db)
    db.execSQL("CREATE TABLE shelves (id INTEGER PRIMARY KEY, name TEXT NOT NULL)")
    db.execSQL("INSERT INTO shelves (id, name) VALUES (1, 'Library')")
    db.execSQL("""
      CREATE TABLE shelf_documents (
        shelf_id INTEGER NOT NULL REFERENCES shelves(id) ON DELETE CASCADE,
        document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
        PRIMARY KEY (shelf_id, document_id)
      )
    """)
    db.execSQL("""
      CREATE TABLE reading_progress (
        document_id TEXT PRIMARY KEY NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
        position TEXT NOT NULL
      )
    """)
  }

  override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) {
    if (oldVersion == 1) upgradeFormats(db)
    if (oldVersion < 3) addMetadataColumns(db)
    if (oldVersion < 4) addLibraryColumns(db)
    if (oldVersion < 5) addFileColumns(db)
  }

  private fun addFileColumns(db: SQLiteDatabase) {
    db.execSQL("ALTER TABLE documents ADD COLUMN folder TEXT")
    db.execSQL("ALTER TABLE documents ADD COLUMN file_size INTEGER")
    db.execSQL("ALTER TABLE documents ADD COLUMN file_added INTEGER")
  }

  // Backfill only manually picked rows from older versions. Don't guess
  // their import dates from reading history or Library membership.
  fun backfillPicked(scanner: BookScanner) {
    val missing = mutableListOf<Pair<String, String>>()
    readableDatabase.rawQuery("""SELECT id, picked_uri FROM documents
        WHERE picked_uri IS NOT NULL AND file_added IS NULL""", null).use {
      while (it.moveToNext()) missing.add(it.getString(0) to it.getString(1))
    }
    for ((id, uri) in missing) {
      val info = scanner.pickedInfo(android.net.Uri.parse(uri), 0)
      writableDatabase.execSQL("UPDATE documents SET folder = ?, file_size = ?, file_added = 0 WHERE id = ?",
          arrayOf<Any?>(info.folder, info.bytes, id))
    }
  }

  private fun addLibraryColumns(db: SQLiteDatabase) {
    db.execSQL("ALTER TABLE documents ADD COLUMN favorite INTEGER NOT NULL DEFAULT 0")
    db.execSQL("ALTER TABLE documents ADD COLUMN reading_status TEXT NOT NULL DEFAULT 'none'")
    db.execSQL("ALTER TABLE documents ADD COLUMN added_at INTEGER NOT NULL DEFAULT 0")
    db.execSQL("ALTER TABLE documents ADD COLUMN opened_at INTEGER NOT NULL DEFAULT 0")
    db.execSQL("ALTER TABLE documents ADD COLUMN read_seconds REAL NOT NULL DEFAULT 0")
    db.execSQL("ALTER TABLE documents ADD COLUMN progress REAL NOT NULL DEFAULT 0")
  }

  private fun upgradeFormats(db: SQLiteDatabase) {
    // SQLiteOpenHelper wraps the migration in a transaction. Preserve both
    // child tables before dropping the old two-format constraint cascades.
    db.execSQL("CREATE TEMP TABLE old_books AS SELECT * FROM documents")
    db.execSQL("CREATE TEMP TABLE old_shelves AS SELECT * FROM shelf_documents")
    db.execSQL("CREATE TEMP TABLE old_progress AS SELECT * FROM reading_progress")
    db.execSQL("DROP TABLE documents")
    createDocuments(db)
    db.execSQL("INSERT INTO documents SELECT * FROM old_books")
    db.execSQL("INSERT INTO shelf_documents SELECT * FROM old_shelves")
    db.execSQL("INSERT INTO reading_progress SELECT * FROM old_progress")
    db.execSQL("DROP TABLE old_books")
    db.execSQL("DROP TABLE old_shelves")
    db.execSQL("DROP TABLE old_progress")
  }

  fun setInLibrary(id: String, selected: Boolean) = transaction { db ->
    membership(db, id, selected)
  }

  private fun membership(db: SQLiteDatabase, id: String, selected: Boolean) {
    if (selected) {
      db.execSQL("INSERT OR IGNORE INTO shelf_documents (shelf_id, document_id) VALUES (1, ?)", arrayOf(id))
      db.execSQL("UPDATE documents SET added_at = ? WHERE id = ? AND added_at = 0",
          arrayOf<Any>(System.currentTimeMillis(), id))
    } else {
      // Custom assignments stay dormant until the book is restored to Library.
      db.execSQL("DELETE FROM shelf_documents WHERE shelf_id = 1 AND document_id = ?", arrayOf(id))
    }
  }

  private fun <T> transaction(write: (SQLiteDatabase) -> T): T {
    val db = writableDatabase
    db.beginTransaction()
    try {
      val result = write(db)
      db.setTransactionSuccessful()
      return result
    } finally {
      db.endTransaction()
    }
  }

  internal data class Change(val id: String, val selected: Boolean, val favorite: Boolean, val status: String)

  internal fun updateBooks(changes: List<Change>) = transaction { db ->
    for (book in changes) {
      require(book.status in listOf("none", "reading", "later", "finished"))
      val values = ContentValues().apply {
        put("favorite", book.favorite)
        put("reading_status", book.status)
      }
      check(db.update("documents", values, "id = ?", arrayOf(book.id)) == 1)
      membership(db, book.id, book.selected)
    }
  }

  internal data class Shelf(val id: Long, val name: String, val ids: MutableList<String> = mutableListOf())

  internal fun shelves(): List<Shelf> {
    val shelves = linkedMapOf<Long, Shelf>()
    readableDatabase.rawQuery("""
      SELECT s.id, s.name, m.document_id FROM shelves s
      LEFT JOIN shelf_documents m ON m.shelf_id = s.id
      WHERE s.id > 1 ORDER BY s.id, m.document_id
    """, null).use { row ->
      while (row.moveToNext()) {
        val id = row.getLong(0)
        val shelf = shelves.getOrPut(id) { Shelf(id, row.getString(1)) }
        if (!row.isNull(2)) shelf.ids.add(row.getString(2))
      }
    }
    return shelves.values.toList()
  }

  // One transaction per shelf edit, including multi-select and restoring a deleted shelf.
  fun saveShelf(id: Long, name: String, ids: List<String>): Long = transaction { db ->
    val title = name.trim()
    require((id == 0L || id > 1) && title.length in 1..80)
    db.rawQuery("SELECT id FROM shelves WHERE id != ? AND name = ? COLLATE NOCASE",
        arrayOf(id.toString(), title)).use { check(!it.moveToFirst()) }
    val values = ContentValues().apply { put("name", title) }
    val key = if (id == 0L) db.insertOrThrow("shelves", null, values) else {
      if (db.update("shelves", values, "id = ?", arrayOf(id.toString())) == 0) {
        values.put("id", id)
        db.insertOrThrow("shelves", null, values)
      }
      db.delete("shelf_documents", "shelf_id = ?", arrayOf(id.toString()))
      id
    }
    for (book in ids.distinct()) {
      db.execSQL("INSERT INTO shelf_documents (shelf_id, document_id) VALUES (?, ?)", arrayOf<Any>(key, book))
    }
    key
  }

  fun deleteShelf(id: Long) {
    require(id > 1)
    check(writableDatabase.delete("shelves", "id = ?", arrayOf(id.toString())) == 1)
  }

  fun saveReading(id: String, position: String, progress: Double, seconds: Double) = transaction { db ->
    require(progress in 0.0..1.0 && seconds.isFinite() && seconds >= 0 && position.length < 128)
    db.execSQL("INSERT OR REPLACE INTO reading_progress (document_id, position) VALUES (?, ?)",
        arrayOf(id, position))
    db.execSQL("""UPDATE documents SET opened_at = ?, progress = ?, read_seconds = read_seconds + ?,
        reading_status = CASE WHEN reading_status = 'finished' THEN 'finished' ELSE 'reading' END
        WHERE id = ?""", arrayOf<Any>(System.currentTimeMillis(), progress, seconds, id))
  }

  fun addFile(id: String, uri: String, bookmark: String, title: String, format: String,
      info: BookScanner.FileInfo) {
    val db = writableDatabase
    db.beginTransaction()
    try {
      // A repeated selection can restore a lost grant without changing shelf membership.
      val key = db.rawQuery("SELECT id FROM documents WHERE picked_uri = ?", arrayOf(uri)).use {
        if (it.moveToFirst()) it.getString(0) else id
      }
      db.execSQL("INSERT OR IGNORE INTO documents(id, title, format) VALUES (?, ?, ?)",
          arrayOf(key, title, format))
      resetMetadata(db, key, java.util.UUID.randomUUID().toString())
      db.execSQL("""UPDATE documents SET picked_uri = ?, bookmark = ?, title = ?, format = ?,
          folder = COALESCE(?, folder), file_size = COALESCE(?, file_size),
          file_added = COALESCE(file_added, ?) WHERE id = ?""",
          arrayOf<Any?>(uri, bookmark, title, format, info.folder, info.bytes, info.added, key))
      db.setTransactionSuccessful()
    } finally {
      db.endTransaction()
    }
  }

  fun refresh(scanner: BookScanner, formats: Set<String>) {
    val db = writableDatabase
    db.beginTransaction()
    try {
      // Keep the last good index if Android interrupts a scan. Never replace a
      // document row, since replacement would cascade to its shelves and progress.
      // Disabling a type must not break previously chosen Library books.
      db.execSQL("""UPDATE documents SET scanned_uri = NULL WHERE scanned_uri IS NOT NULL
          AND id NOT IN (SELECT document_id FROM shelf_documents)""")
      for (format in formats) {
        db.execSQL("UPDATE documents SET scanned_uri = NULL WHERE format = ?", arrayOf(format))
      }
      scanner.forEachBook(formats) { uri, title, format, version, info ->
        db.execSQL("INSERT OR IGNORE INTO documents(id, title, format) VALUES (?, ?, ?)",
            arrayOf(uri, title, format))
        resetMetadata(db, uri, version)
        db.execSQL("""UPDATE documents SET scanned_uri = ?, title = ?, format = ?,
            folder = ?, file_size = ?, file_added = ? WHERE id = ?""",
            arrayOf<Any?>(uri, title, format, info.folder, info.bytes, info.added, uri))
      }
      db.execSQL("""DELETE FROM documents WHERE scanned_uri IS NULL AND picked_uri IS NULL
          AND id NOT IN (SELECT document_id FROM shelf_documents)
          AND id NOT IN (SELECT document_id FROM reading_progress)""")
      db.setTransactionSuccessful()
    } finally {
      db.endTransaction()
    }
  }

  private fun resetMetadata(db: SQLiteDatabase, id: String, version: String) {
    db.execSQL("""UPDATE documents SET source_version = ?, book_title = NULL, author = NULL,
        cover_name = NULL, metadata_ready = 0 WHERE id = ? AND source_version != ?""",
        arrayOf(version, id, version))
  }

  internal fun saveMetadata(id: String, version: String, details: BookDetails, cover: String?): Boolean {
    val values = ContentValues().apply {
      put("book_title", details.title)
      put("author", details.author)
      put("cover_name", cover)
      put("metadata_ready", 1)
    }
    // A rescan may have replaced this file while it was being read.
    return writableDatabase.update("documents", values, "id = ? AND source_version = ?",
        arrayOf(id, version)) == 1
  }

  fun coverNames(): Set<String> {
    val names = mutableSetOf<String>()
    readableDatabase.rawQuery("SELECT cover_name FROM documents WHERE cover_name IS NOT NULL", null).use {
      while (it.moveToNext()) names.add(it.getString(0))
    }
    return names
  }

  // Keep column positions with the projection. The bridge uses named fields.
  internal class BookRow(row: Cursor) {
    private companion object {
      val previewFormats = setOf("EPUB", "FB2", "FB2.ZIP", "PDF")
    }

    val id: String = row.getString(0)
    val picked: String? = row.getString(1)
    val scanned: String? = row.getString(2)
    val fileTitle: String = row.getString(3)
    val format: String = row.getString(4)
    val selected = row.getInt(5) != 0
    val title: String? = row.getString(6)
    val author: String? = row.getString(7)
    val coverName: String? = row.getString(8)
    val ready = row.getInt(9) != 0
    val version: String = row.getString(10)
    val favorite = row.getInt(11) != 0
    val status: String = row.getString(12)
    val addedAt = row.getDouble(13)
    val openedAt = row.getDouble(14)
    val seconds = row.getDouble(15)
    val progress = row.getDouble(16)
    val position: String? = row.getString(17)
    val folder: String? = row.getString(18)
    val bytes = if (row.isNull(19)) null else row.getDouble(19)
    val fileAdded = row.getDouble(20)

    fun needsMetadata(coverUri: String?) =
        format in previewFormats && (!ready || (coverName != null && coverUri == null) ||
            (selected && BookThumbnails.needsUpgrade(coverName)))
  }

  fun list(id: String? = null) = readableDatabase.rawQuery("""
    SELECT d.id, d.picked_uri, d.scanned_uri, d.title, d.format, s.document_id IS NOT NULL,
           d.book_title, d.author, d.cover_name, d.metadata_ready, d.source_version,
           d.favorite, d.reading_status, d.added_at, d.opened_at, d.read_seconds, d.progress, p.position,
           d.folder, d.file_size, d.file_added
    FROM documents d LEFT JOIN shelf_documents s ON d.id = s.document_id AND s.shelf_id = 1
    LEFT JOIN reading_progress p ON p.document_id = d.id
    ${if (id == null) "" else "WHERE d.id = ?"}
    ORDER BY d.title COLLATE NOCASE, d.id
  """, id?.let { arrayOf(it) })
}
