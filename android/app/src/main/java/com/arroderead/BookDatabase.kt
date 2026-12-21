package com.arroderead

import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper

class BookDatabase(context: Context) : SQLiteOpenHelper(context, "books.db", null, 2) {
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

  override fun onCreate(db: SQLiteDatabase) {
    createDocuments(db)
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
    check(oldVersion == 1 && newVersion == 2)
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

  fun setInLibrary(id: String, selected: Boolean) {
    val sql = if (selected) {
      "INSERT OR IGNORE INTO shelf_documents (shelf_id, document_id) VALUES (1, ?)"
    } else {
      "DELETE FROM shelf_documents WHERE shelf_id = 1 AND document_id = ?"
    }
    writableDatabase.execSQL(sql, arrayOf(id))
  }

  fun addFile(id: String, uri: String, bookmark: String, title: String, format: String) {
    val db = writableDatabase
    db.beginTransaction()
    try {
      // A repeated selection can restore a lost grant without changing shelf membership.
      val key = db.rawQuery("SELECT id FROM documents WHERE picked_uri = ?", arrayOf(uri)).use {
        if (it.moveToFirst()) it.getString(0) else id
      }
      db.execSQL("INSERT OR IGNORE INTO documents(id, title, format) VALUES (?, ?, ?)",
          arrayOf(key, title, format))
      db.execSQL("UPDATE documents SET picked_uri = ?, bookmark = ?, title = ?, format = ? WHERE id = ?",
          arrayOf(uri, bookmark, title, format, key))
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
      scanner.forEachBook(formats) { uri, title, format ->
        db.execSQL("INSERT OR IGNORE INTO documents(id, title, format) VALUES (?, ?, ?)",
            arrayOf(uri, title, format))
        db.execSQL("UPDATE documents SET scanned_uri = ?, title = ?, format = ? WHERE id = ?",
            arrayOf(uri, title, format, uri))
      }
      db.execSQL("""DELETE FROM documents WHERE scanned_uri IS NULL AND picked_uri IS NULL
          AND id NOT IN (SELECT document_id FROM shelf_documents)
          AND id NOT IN (SELECT document_id FROM reading_progress)""")
      db.setTransactionSuccessful()
    } finally {
      db.endTransaction()
    }
  }

  fun list() = readableDatabase.rawQuery("""
    SELECT d.id, d.picked_uri, d.scanned_uri, d.title, d.format, s.document_id IS NOT NULL
    FROM documents d LEFT JOIN shelf_documents s ON d.id = s.document_id AND s.shelf_id = 1
    ORDER BY d.title COLLATE NOCASE, d.id
  """, null)
}
