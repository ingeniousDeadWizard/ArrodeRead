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
  private val pictures = BookThumbnails(cache)
  private val anchor = Regex("""<[^<>]{1,500}?\s(?:id|name)\s*=\s*["']([^"'<>]{1,150})["'][^<>]*>""", RegexOption.IGNORE_CASE)
  private val hidden = Regex("""<(script|style)\b[^>]*>[\s\S]*?</\1\s*>""", RegexOption.IGNORE_CASE)
  private val element = Regex("""<image\b[^>]*?\s(?:xlink:)?href=["']([^"'<>]+)["'][^>]*>""", RegexOption.IGNORE_CASE)

  fun render(epub: BookEpub, index: Int, body: String, result: WritableMap, textOnly: Boolean) {
    val anchors = mutableListOf<String>()
    val source = anchor.replace(element.replace(hidden.replace(body, ""), "<img src=\"$1\">")) {
      if (anchors.size >= 4096) it.value else {
        anchors.add(it.groupValues[1])
        "<a href=\"arrode-anchor:${anchors.lastIndex}\">&#8203;</a>" + it.value
      }
    }
    val rich = Html.fromHtml(source, Html.FROM_HTML_MODE_LEGACY)
    result.putString("text", rich.toString())
    if (textOnly) return
    val ranges = Arguments.createArray()
    var images = 0
    for (span in rich.getSpans(0, rich.length, Any::class.java).take(10000)) {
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
        is AlignmentSpan -> if (span.alignment == Layout.Alignment.ALIGN_CENTER) "center" else continue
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
          if (++images > 12) continue
          val href = span.source ?: continue
          value = runCatching {
            pictures.save(epub.illustration(index, href), true)?.let { android.net.Uri.fromFile(it).toString() }
          }.getOrNull() ?: continue
          "image"
        }
        else -> continue
      }
      ranges.pushMap(Arguments.createMap().apply {
        putInt("start", start)
        putInt("end", end)
        putString("kind", kind)
        value?.let { putString("value", it) }
      })
    }
    result.putArray("spans", ranges)
    if (images > 0) File(cache, "covers").listFiles()?.sortedByDescending { it.lastModified() }
        ?.drop(64)?.forEach { it.delete() }
  }
}
