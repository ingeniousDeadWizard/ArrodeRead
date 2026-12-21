package com.arroderead

import org.xml.sax.Attributes

internal data class BookRange(val start: Int, val end: Int, val kind: String, val value: String? = null)

// Keep the original UTF-16 body and section boundaries. Styles and image
// insertions refer to offsets in that body, just like saved highlights.
internal class Fb2Content(private val savePicture: (String) -> String?) {
  private val body = StringBuilder()
  private val intro = StringBuilder()
  private val ranges = mutableListOf<BookRange>()
  private val images = mutableMapOf<String, String>()
  private val opened = mutableListOf<Pair<String, Int>>()
  private var inTitleInfo = false
  private var inAnnotation = false
  private var inCover = false
  private var inside = false
  private var cover: String? = null
  private var binaryId: String? = null
  private var encoded: StringBuilder? = null

  fun start(name: String, attrs: Attributes) {
    when (name) {
      "title-info" -> inTitleInfo = true
      "coverpage" -> inCover = inTitleInfo
      "annotation" -> inAnnotation = inTitleInfo
      "body" -> inside = true
      "binary" -> {
        val id = attrs.getValue("id") ?: return
        if (id.length <= 512 && images.size < 1024) {
          binaryId = id
          encoded = StringBuilder()
        }
      }
      "image" -> {
        val href = attrs.getValue("http://www.w3.org/1999/xlink", "href") ?: attrs.getValue("href") ?: return
        if (!href.startsWith("#") || href.length !in 2..513) return
        val id = href.drop(1)
        if (inCover && cover == null) cover = id
        if (inside) add(BookRange(body.length, body.length, "image", id))
      }
    }
    if (inside && name in formats) {
      require(opened.size < 128)
      opened.add(name to body.length)
    }
  }

  fun characters(buffer: CharArray, start: Int, length: Int) {
    if (inside) {
      require(body.length + length <= 8 * 1024 * 1024)
      body.append(buffer, start, length)
    } else if (inAnnotation && intro.length < 32000) {
      intro.append(buffer, start, minOf(length, 32000 - intro.length))
    } else {
      val data = encoded ?: return
      if (data.length + length > 8 * 1024 * 1024) encoded = null
      else data.append(buffer, start, length)
    }
  }

  fun end(name: String) {
    if (inside) {
      if (opened.lastOrNull()?.first == name) {
        val start = opened.removeAt(opened.lastIndex).second
        if (body.length > start) add(BookRange(start, body.length, formats.getValue(name)))
      }
      if (name == "p" || name == "v" || name == "title" || name == "empty-line") body.append("\n\n")
    }
    when (name) {
      "p" -> if (inAnnotation && intro.length < 32000) intro.append('\n')
      "title-info" -> inTitleInfo = false
      "coverpage" -> inCover = false
      "annotation" -> inAnnotation = false
      "body" -> inside = false
      "binary" -> {
        val id = binaryId
        val data = encoded
        encoded = null
        binaryId = null
        if (id != null && data != null) {
          // A corrupt illustration should not make its chapter unreadable.
          runCatching { savePicture(data.toString()) }.getOrNull()?.let { images[id] = it }
        }
      }
    }
  }

  private fun add(range: BookRange) {
    if (ranges.size < 100000) ranges.add(range)
  }

  data class Publication(val text: String, val spans: List<BookRange>,
      val annotation: String, val coverUri: String?) {
    fun section(from: Int, end: Int): List<BookRange> = buildList {
      if (from == 0 && coverUri != null) add(BookRange(0, 0, "image", coverUri))
      for (span in spans) {
        if (span.start > end) break
        if (span.kind == "image") {
          if (span.start in from until end || (end == text.length && span.start == end)) {
            add(span.copy(start = span.start - from, end = span.start - from))
          }
        } else if (span.end > from && span.start < end) {
          add(span.copy(start = maxOf(span.start, from) - from, end = minOf(span.end, end) - from))
        }
      }
    }
  }

  fun finish(): Publication {
    val offset = body.indexOfFirst { !it.isWhitespace() }.coerceAtLeast(0)
    val text = body.toString().trim()
    val spans = ranges.mapNotNull { range ->
      val start = (range.start - offset).coerceIn(0, text.length)
      val end = (range.end - offset).coerceIn(0, text.length)
      if (range.kind == "image") {
        images[range.value]?.let { BookRange(start, start, "image", it) }
      } else if (end > start) range.copy(start = start, end = end) else null
    }.sortedBy { it.start }
    val annotation = intro.lineSequence().map { it.trim() }.filter { it.isNotEmpty() }.joinToString("\n")
    val firstIsCover = ranges.any { it.kind == "image" && it.start <= offset && it.value == cover }
    return Publication(text, spans, annotation, if (firstIsCover) null else images[cover])
  }

  companion object {
    private val formats = mapOf(
        "title" to "heading", "subtitle" to "subtitle", "emphasis" to "italic",
        "strong" to "bold", "strikethrough" to "strike", "sup" to "sup",
        "sub" to "small", "cite" to "quote", "epigraph" to "quote",
        "text-author" to "right", "v" to "verse", "code" to "code")
  }
}
