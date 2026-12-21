package com.arroderead

import java.io.FilterReader
import java.io.InputStream
import java.io.InputStreamReader
import java.io.Reader
import java.nio.charset.Charset
import java.util.zip.ZipInputStream
import javax.xml.parsers.SAXParserFactory
import org.xml.sax.Attributes
import org.xml.sax.InputSource
import org.xml.sax.SAXException
import org.xml.sax.helpers.DefaultHandler

// FictionBook contains the cover as base64, usually after the entire text.
// Stream past the chapters and other illustrations without storing them.
internal class BookFb2(private val decode: (String) -> ByteArray) : DefaultHandler() {
  private var inTitleInfo = false
  private var inAuthor = false
  private var inCover = false
  private var coverId: String? = null
  private var field: String? = null
  private val text = StringBuilder()
  private val names = mutableMapOf<String, String>()
  private var title: String? = null
  private var author: String? = null
  private var image: ByteArray? = null
  private var body: StringBuilder? = null
  private var insideBody = false

  fun readBody(input: InputStream, zipped: Boolean): String {
    body = StringBuilder()
    read(input, zipped)
    return body.toString().trim().also { require(it.isNotEmpty()) }
  }

  fun read(input: InputStream, zipped: Boolean): BookDetails {
    if (zipped) {
      ZipInputStream(input.buffered()).use { zip ->
        val buffer = ByteArray(8192)
        var remaining = 8 * 1024 * 1024
        repeat(512) {
          val entry = zip.nextEntry ?: error("No FB2 document")
          if (entry.name.endsWith(".fb2", ignoreCase = true)) return parse(zip)
          while (true) {
            val count = zip.read(buffer)
            if (count < 0) break
            remaining -= count
            require(remaining >= 0)
          }
        }
        error("Too many archive entries")
      }
    }
    return parse(input)
  }

  private fun parse(input: InputStream): BookDetails {
    val stream = input.buffered()
    stream.mark(512)
    val header = ByteArray(512)
    val size = stream.read(header)
    require(size > 0)
    stream.reset()
    val prefix = String(header, 0, size, Charsets.ISO_8859_1)
    if (prefix.startsWith("\u00ef\u00bb\u00bf")) repeat(3) { stream.read() }
    val charset = when {
      prefix.startsWith("\u00ff\u00fe") || prefix.startsWith("\u00fe\u00ff") -> Charsets.UTF_16
      prefix.startsWith("<?xml") -> {
        val encoding = Regex("""encoding\s*=\s*["']([^"']+)["']""", RegexOption.IGNORE_CASE)
            .find(prefix.substringBefore("?>"))?.groupValues?.get(1)
        encoding?.let { Charset.forName(it) } ?: Charsets.UTF_8
      }
      else -> Charsets.UTF_8
    }
    val parser = SAXParserFactory.newInstance().apply { isNamespaceAware = true }
    val reader = SafeReader(InputStreamReader(stream, charset))
    try {
      parser.newSAXParser().parse(InputSource(reader), this)
    } catch (_: Complete) {
      // Stop at the end of the metadata or the requested image.
    }
    return BookDetails(title, author, image)
  }

  private class Complete : SAXException()

  override fun startElement(uri: String, local: String, name: String, attrs: Attributes) {
    if (body != null) {
      if (local == "body") insideBody = true
      return
    }
    if (local == "binary" && coverId != null && attrs.getValue("id") == coverId) {
      field = local
      text.setLength(0)
    }
    if (local == "title-info") inTitleInfo = true
    if (!inTitleInfo) return
    when (local) {
      "author" -> inAuthor = author == null
      "coverpage" -> inCover = true
      "image" -> if (inCover && coverId == null) {
        val href = attrs.getValue("http://www.w3.org/1999/xlink", "href") ?: attrs.getValue("href")
        coverId = href?.takeIf { it.startsWith("#") && it.length > 1 }?.drop(1)
      }
      "book-title", "first-name", "middle-name", "last-name", "nickname" ->
        if (local == "book-title" || inAuthor) {
          field = local
          text.setLength(0)
        }
    }
  }

  override fun characters(chars: CharArray, start: Int, length: Int) {
    if (insideBody) {
      val result = checkNotNull(body)
      require(result.length + length <= 8 * 1024 * 1024)
      result.append(chars, start, length)
      return
    }
    if (field == null) return
    if (field == "binary") {
      if (text.length + length > 8 * 1024 * 1024) throw Complete()
      text.append(chars, start, length)
    } else if (text.length < 512) {
      text.append(chars, start, minOf(length, 512 - text.length))
    }
  }

  override fun endElement(uri: String, local: String, name: String) {
    if (body != null) {
      if (insideBody && local in listOf("p", "v", "title", "empty-line")) body?.append("\n\n")
      if (local == "body") insideBody = false
      return
    }
    if (local == field) {
      field = null
      if (local == "binary") {
        image = try { decode(text.toString()) } catch (_: IllegalArgumentException) { null }
        throw Complete()
      }
      val value = text.trim().toString()
      if (value.isNotEmpty()) {
        if (local == "book-title") title = value else names[local] = value
      }
    }
    when (local) {
      "author" -> if (inAuthor) {
        author = listOf("first-name", "middle-name", "last-name")
            .mapNotNull { names[it] }.joinToString(" ").ifEmpty { names["nickname"] }
        inAuthor = false
      }
      "coverpage" -> inCover = false
      "title-info" -> {
        inTitleInfo = false
        if (coverId == null) throw Complete()
      }
    }
  }

  // Reject document types before SAX can expand entities, even at a buffer boundary.
  private class SafeReader(reader: Reader) : FilterReader(reader) {
    private var remaining = 32 * 1024 * 1024
    private var tail = ""

    override fun read(buffer: CharArray, offset: Int, length: Int): Int {
      val count = super.read(buffer, offset, length)
      if (count <= 0) return count
      remaining -= count
      require(remaining >= 0)
      val chunk = tail + String(buffer, offset, count)
      require("<!DOCTYPE" !in chunk)
      tail = chunk.takeLast(8)
      return count
    }

    override fun read(): Int {
      val one = CharArray(1)
      return if (read(one, 0, 1) < 0) -1 else one[0].code
    }
  }
}
