package com.arroderead

import android.content.Context
import android.net.Uri
import android.provider.OpenableColumns
import android.text.Html
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.WritableMap
import java.io.File

// Called serially on the catalog's reader executor. Never execute document scripts.
internal class BookReader(private val context: Context, private val pdf: BookPdfPreviews) {
  private val pages = File(context.cacheDir, "reader-pages")
  private val markup = BookMarkup(context.cacheDir)
  private var epubKey: Triple<String, String, Uri>? = null
  private var epub: BookEpub? = null
  private var textKey: Pair<String, String>? = null
  private var sections = emptyList<String>()

  fun read(book: BookDatabase.BookRow, uri: Uri, index: Int, textOnly: Boolean = false): WritableMap {
    require(index >= -1)
    val result = Arguments.createMap()
    if (index == -1) {
      runCatching {
        context.contentResolver.query(uri, arrayOf(OpenableColumns.SIZE), null, null, null)?.use {
          if (it.moveToFirst() && !it.isNull(0)) result.putDouble("size", it.getDouble(0))
        }
      }
    }
    fun open() = checkNotNull(context.contentResolver.openInputStream(uri))
    when (book.format) {
      "PDF" -> readPdf(uri, index, result, textOnly)
      "EPUB" -> {
        val key = Triple(book.id, book.version, uri)
        if (key != epubKey) {
          epub = BookEpub(::open)
          epubKey = key
        }
        val publication = checkNotNull(epub)
        val section = publication.section(index)
        result.putInt("count", section.headings.size)
        if (!textOnly) result.putArray("headings", Arguments.createArray().apply {
          section.headings.forEach { pushString(it) }
        })
        section.description?.let { result.putString("description", plainText(it)) }
        section.html?.let { html ->
          val body = Regex("<body\\b[^>]*>", RegexOption.IGNORE_CASE).find(html)
          val content = if (body == null) html else html.substring(body.range.last + 1)
          markup.render(publication, index, content, result, textOnly)
        }
      }
      "TXT", "FB2", "FB2.ZIP" -> {
        val key = book.id to book.version
        if (textKey != key) {
          val text = open().use { input ->
            if (book.format == "TXT") {
              val buffer = CharArray(8192)
              val reader = input.bufferedReader()
              buildString {
                while (true) {
                  val count = reader.read(buffer)
                  if (count < 0) break
                  require(length + count <= 8 * 1024 * 1024)
                  append(buffer, 0, count)
                }
              }.trim()
            } else {
              BookFb2 { error("Unexpected illustration") }.readBody(input, book.format == "FB2.ZIP")
            }
          }
          require(text.isNotEmpty())
          sections = splitText(text)
          textKey = key
        }
        result.putInt("count", sections.size)
        if (index >= 0) result.putString("text", sections[index])
      }
      else -> error("Unsupported format")
    }
    return result
  }

  private fun plainText(html: String) = Html.fromHtml(html, Html.FROM_HTML_MODE_LEGACY)
      .toString().replace("\uFFFC", "").trim()

  private fun splitText(text: String): List<String> = buildList {
    var start = 0
    while (start < text.length) {
      var end = minOf(start + 24000, text.length)
      if (end < text.length) {
        val split = text.lastIndexOfAny(charArrayOf('\n', ' '), end - 1)
        if (split > start + 12000) end = split + 1
        if (text[end - 1].isHighSurrogate()) end--
      }
      add(text.substring(start, end))
      start = end
    }
  }

  private fun readPdf(uri: Uri, index: Int, result: WritableMap, textOnly: Boolean) {
    // A negative index asks for information without drawing the page.
    val file = if (index < 0 || textOnly) null else {
      pages.mkdirs()
      File.createTempFile("page-", ".jpg", pages)
    }
    try {
      val info = checkNotNull(pdf.render(uri, file, true, index))
      result.putInt("count", info.count)
      info.text?.let { result.putString("text", it) }
      if (file != null) {
        result.putString("imageUri", Uri.fromFile(file).toString())
        result.putDouble("aspectRatio", info.ratio)
        pages.listFiles()?.sortedByDescending { it.lastModified() }?.drop(12)?.forEach {
          if (it != file) it.delete()
        }
      }
    } catch (error: Exception) {
      file?.delete()
      throw error
    }
  }
}
