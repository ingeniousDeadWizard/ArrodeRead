package com.arroderead

import android.graphics.Typeface
import android.text.Html
import android.text.Layout
import android.text.style.*
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.WritableMap
import java.io.File

/** Convert EPUB markup to plain text and ranges, without a browser or remote requests. */
internal class BookMarkup(cacheDir: File) {
  private val cache = File(cacheDir, "illustrations")
  private val pictures = BookIllustrations(cache)
  private var publication: BookEpub? = null
  private val saved = mutableMapOf<Pair<Int, String>, String>()
  private val anchor = Regex("""<[^<>]{1,500}?\s(?:id|name)\s*=\s*["']([^"'<>]{1,150})["'][^<>]*>""", RegexOption.IGNORE_CASE)
  fun render(epub: BookEpub, index: Int, html: String, result: WritableMap, textOnly: Boolean) {
    if (publication !== epub) {
      pictures.reset()
      saved.clear()
      publication = epub
    }
    val body = EpubStyles().apply(html) { epub.stylesheet(index, it) }
    val anchors = mutableListOf<String>()
    val source = anchor.replace(body) {
      if (anchors.size >= 4096) it.value else {
        anchors.add(it.groupValues[1])
        "<a href=\"arrode-anchor:${anchors.lastIndex}\">&#8203;</a>" + it.value
      }
    }
    val extra = mutableListOf<BookRange>()
    val opened = mutableMapOf<String, MutableList<Int>>()
    val rich = Html.fromHtml(source, Html.FROM_HTML_MODE_LEGACY, null) { opening, tag, output, _ ->
      if (!tag.startsWith("arrode")) return@fromHtml
      val kind = tag.removePrefix("arrode")
      if (kind !in EpubStyles.kinds || extra.size >= 10000) return@fromHtml
      val stack = opened.getOrPut(kind) { mutableListOf() }
      if (opening) stack.add(output.length)
      else if (stack.isNotEmpty()) {
        val start = stack.removeAt(stack.lastIndex)
        if (start < output.length) extra.add(BookRange(start, output.length, kind))
      }
    }
    result.putString("text", rich.toString())
    if (textOnly) return
    val ranges = Arguments.createArray()
    val spans = rich.getSpans(0, rich.length, Any::class.java).take(10000)
    val missing = spans.filterIsInstance<ImageSpan>().mapNotNull { it.source }
        .filter { (index to it) !in saved }.toSet()
    runCatching {
      epub.illustrations(index, missing) { source, bytes ->
        runCatching { pictures.save(bytes) }.getOrNull()?.let { saved[index to source] = it }
      }
    }
    for (range in extra) pictures.push(ranges, range)
    for (span in spans) {
      val start = rich.getSpanStart(span)
      val end = rich.getSpanEnd(span)
      if (start < 0 || end <= start) continue
      var value: String? = null
      val kind = when (span) {
        is StyleSpan -> if (span.style == Typeface.ITALIC) "italic" else "bold"
        is UnderlineSpan -> "underline"
        is StrikethroughSpan -> "strike"
        is SuperscriptSpan -> "sup"
        is RelativeSizeSpan -> if (span.sizeChange > 1f) "heading" else "small"
        is AlignmentSpan -> when (span.alignment) {
          Layout.Alignment.ALIGN_CENTER -> "center"
          Layout.Alignment.ALIGN_OPPOSITE -> "right"
          else -> continue
        }
        is QuoteSpan -> "quote"
        is URLSpan -> {
          if (span.url.startsWith("arrode-anchor:")) {
            val id = span.url.substringAfter(':').toIntOrNull() ?: continue
            value = anchors.getOrNull(id) ?: continue
            "anchor"
          } else {
            value = epub.link(index, span.url) ?: continue
            "link"
          }
        }
        is ImageSpan -> {
          val href = span.source ?: continue
          value = saved[index to href] ?: continue
          "image"
        }
        else -> continue
      }
      pictures.push(ranges, BookRange(start, end, kind, value))
    }
    result.putArray("spans", ranges)
  }
}
