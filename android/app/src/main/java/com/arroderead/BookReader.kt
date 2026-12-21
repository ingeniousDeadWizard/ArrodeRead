package com.arroderead

import android.content.Context
import android.net.Uri
import android.provider.OpenableColumns
import android.text.Html
import android.util.Base64
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.WritableMap
import java.io.File

// Called serially on the catalog's reader executor. Never execute document scripts.
internal class BookReader(private val context: Context, private val pdf: BookPdfPreviews) {
  private val pages = File(context.cacheDir, "reader-pages")
  private val markup = BookMarkup(context.cacheDir)
  private val pictures = BookIllustrations(File(context.cacheDir, "fb2-pictures"))
  private var fiction: Fb2Content.Publication? = null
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
      "PDF" -> readPdf(uri, book.version, index, result, textOnly)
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
          markup.render(publication, index, html, result, textOnly)
        }
      }
      "TXT", "FB2", "FB2.ZIP" -> {
        val key = book.id to book.version
        if (textKey != key) {
          textKey = null
          fiction = null
          pictures.reset()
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
              val content = BookFb2 { Base64.decode(it, Base64.DEFAULT) }
                  .publication(input, book.format == "FB2.ZIP", pictures::save)
              fiction = content
              content.text
            }
          }
          require(text.isNotEmpty() || fiction?.spans?.isNotEmpty() == true || fiction?.coverUri != null)
          sections = splitText(text).ifEmpty { listOf("") }
          textKey = key
        }
        result.putInt("count", sections.size)
        if (index >= 0) {
          result.putString("text", sections[index])
          if (!textOnly) fiction?.let { content ->
            val from = sections.take(index).sumOf { it.length }
            if (index == 0 && content.annotation.isNotEmpty()) result.putString("annotation", content.annotation)
            result.putArray("spans", Arguments.createArray().apply {
              content.section(from, from + sections[index].length).forEach { pictures.push(this, it) }
            })
          }
        }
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

  private data class CachedPage(val file: File?, val info: BookPdfPreviews.Result) {
    fun available() = info.token?.let { PdfBitmaps.get(it) != null } ?: (file?.isFile == true)
    fun source() = info.token ?: Uri.fromFile(checkNotNull(file)).toString()
  }
  private data class PageKey(val uri: Uri, val version: String, val index: Int, val detail: Boolean, val width: Int)
  private val rendered = LinkedHashMap<PageKey, CachedPage>(16, 0.75f, true)

  fun detail(uri: Uri, version: String, index: Int): String {
    val result = Arguments.createMap()
    readPdf(uri, version, index, result, textOnly = false, detail = true)
    return checkNotNull(result.getString("imageUri"))
  }

  private fun readPdf(uri: Uri, version: String, index: Int, result: WritableMap,
      textOnly: Boolean, detail: Boolean = false) {
    val width = if (detail) 0 else context.resources.displayMetrics.widthPixels
    val key = PageKey(uri, version, index, detail, width)
    val cached = rendered[key]?.takeIf { it.available() }
    if (cached != null && !textOnly) {
      result.putInt("count", cached.info.count)
      result.putString("imageUri", cached.source())
      result.putDouble("aspectRatio", cached.info.ratio)
      return
    }
    val draw = index >= 0 && !textOnly
    var file: File? = null
    try {
      // A shared page bypasses JPEG encoding, disk I/O and decoding. Keep
      // the file path as a fallback if shared memory is unavailable.
      val memory = if (draw && android.os.Build.VERSION.SDK_INT >= 31) {
        runCatching {
          pdf.render(uri, null, true, index, version = version, detail = detail, memory = true)
        }.getOrNull()
      } else null
      if (draw && memory == null) {
        pages.mkdirs()
        file = File.createTempFile("page-", ".jpg", pages)
      }
      val info = memory ?: checkNotNull(pdf.render(uri, file, true, index, version = version, detail = detail))
      result.putInt("count", info.count)
      info.text?.let { result.putString("text", it) }
      if (draw) {
        val page = CachedPage(file, info)
        result.putString("imageUri", page.source())
        result.putDouble("aspectRatio", info.ratio)
        rendered.put(key, page)?.file?.delete()
        // Clean leftovers once per reader instance, not on every page turn.
        if (rendered.size == 1) pages.listFiles()?.forEach { if (it != file) it.delete() }
        val limit = if (detail) 4 else 12
        if (rendered.keys.count { it.detail == detail } > limit) {
          val oldest = rendered.keys.first { it.detail == detail }
          rendered.remove(oldest)?.file?.delete()
        }
      }
    } catch (error: Exception) {
      file?.delete()
      throw error
    }
  }
}
