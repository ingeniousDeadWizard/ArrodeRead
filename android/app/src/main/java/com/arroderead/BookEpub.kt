package com.arroderead

import java.io.ByteArrayOutputStream
import java.io.InputStream
import java.io.StringReader
import java.net.URI
import java.util.zip.ZipInputStream
import javax.xml.parsers.SAXParserFactory
import org.xml.sax.Attributes
import org.xml.sax.InputSource
import org.xml.sax.helpers.DefaultHandler

internal data class BookDetails(
    val title: String?,
    val author: String?,
    val image: ByteArray?
)

// Content providers can return non-seekable streams. Reopen for each lookup
// rather than copying the entire book or extracting paths to disk.
internal class BookEpub(private val open: () -> InputStream) {
  private val publication by lazy { packageData() }

  private fun packageData(): Pair<String, PackageMetadata> {
    val container = Container()
    parse(entry("META-INF/container.xml", 128 * 1024), container)
    val path = requireNotNull(container.path)
    val metadata = PackageMetadata()
    parse(entry(path, 2 * 1024 * 1024), metadata)
    return path to metadata
  }

  private fun resolve(path: String, href: String): String {
    val reference = URI(href.replace(" ", "%20"))
    require(!reference.isAbsolute && reference.authority == null)
    val base = URI(null, null, "/$path", null)
    val target = base.resolve(reference).normalize().path.removePrefix("/")
    require(".." !in target.split('/'))
    return target
  }

  data class Section(val headings: List<String>, val description: String?, val html: String?)

  // Spine order is independent of ZIP entry order. Cache only the package
  // and navigation labels, never the full book or an open content stream.
  private val chapters by lazy {
    val (path, metadata) = publication
    metadata.spine.mapNotNull { metadata.items[it] }.map { resolve(path, it) }
  }

  private val labels by lazy {
    val (path, metadata) = publication
    val nav = Navigation()
    metadata.navigation?.let { href ->
      runCatching {
        val source = resolve(path, href)
        val bytes = entry(source, 1024 * 1024)
        val xml = bytes.toString(Charsets.UTF_8).replace(Regex("<!DOCTYPE[^>\\[]*>"), "")
        parse(xml.toByteArray(), nav)
        for ((link, title) in nav.links) {
          runCatching { nav.names.putIfAbsent(resolve(source, link), title) }
        }
      }
    }
    chapters.mapIndexed { i, file ->
      val name = nav.names[file] ?: file.substringAfterLast('/').substringBeforeLast('.').replace('_', ' ')
      "${i + 1}. ${name.take(120)}"
    }
  }

  fun section(index: Int): Section {
    require(chapters.isNotEmpty() && index in -1 until chapters.size)
    val html = if (index < 0) null else
      entry(chapters[index], 2 * 1024 * 1024).toString(Charsets.UTF_8)
    return Section(labels, publication.second.description, html)
  }

  fun link(index: Int, href: String): String? = runCatching {
    val target = if (href.startsWith("#")) index else chapters.indexOf(resolve(chapters[index], href))
    if (target < 0) null else "$target#" + URI(href.replace(" ", "%20")).fragment.orEmpty()
  }.getOrNull()

  fun illustration(index: Int, source: String) =
      entry(resolve(chapters[index], source), 6 * 1024 * 1024)

  private val stylesheets = mutableMapOf<String, String>()

  fun stylesheet(index: Int, source: String): String {
    val path = resolve(chapters[index], source)
    stylesheets[path]?.let { return it }
    val css = entry(path, 256 * 1024).toString(Charsets.UTF_8)
    if (stylesheets.size < 16) stylesheets[path] = css
    return css
  }

  // Read the chapter's missing pictures in a single bounded ZIP pass.
  // Non-seekable document providers would otherwise reopen the whole book
  // for each picture. Ignore remote, missing and oversized entries individually.
  fun illustrations(index: Int, sources: Set<String>, save: (String, ByteArray) -> Unit) {
    val wanted = mutableMapOf<String, MutableList<String>>()
    for (source in sources) {
      val path = runCatching { resolve(chapters[index], source) }.getOrNull() ?: continue
      wanted.getOrPut(path) { mutableListOf() }.add(source)
    }
    if (wanted.isEmpty()) return
    ZipInputStream(open().buffered()).use { zip ->
      val buffer = ByteArray(16384)
      var remaining = 48 * 1024 * 1024
      repeat(4096) {
        val name = zip.nextEntry?.name ?: return
        val matches = wanted.remove(name)
        var output = if (matches != null) ByteArrayOutputStream() else null
        while (true) {
          val count = zip.read(buffer)
          if (count < 0) break
          remaining -= count
          if (remaining < 0) return
          if (output != null && output.size() + count > 8 * 1024 * 1024) output = null
          output?.write(buffer, 0, count)
        }
        if (matches != null && output != null) {
          val bytes = output.toByteArray()
          for (source in matches) save(source, bytes)
        }
        if (wanted.isEmpty()) return
      }
    }
  }

  private class Navigation : DefaultHandler() {
    val names = mutableMapOf<String, String>()
    val links = mutableListOf<Pair<String, String>>()
    private var href: String? = null
    private var capturing = false
    private val label = StringBuilder()
    override fun startElement(uri: String, local: String, name: String, attrs: Attributes) {
      if (local == "a" || local == "text") {
        capturing = true
        label.setLength(0)
        href = attrs.getValue("href")
      }
      if (local == "content") add(attrs.getValue("src"))
    }
    override fun characters(chars: CharArray, start: Int, length: Int) {
      if (capturing && label.length < 160) label.append(chars, start, minOf(length, 160 - label.length))
    }
    override fun endElement(uri: String, local: String, name: String) {
      if (local == "a") add(href)
      if (local == "a" || local == "text") capturing = false
    }
    private fun add(target: String?) {
      if (target != null && label.isNotBlank() && links.size < 10000) links.add(target to label.trim().toString())
    }
  }

  fun read(): BookDetails {
    val (path, metadata) = publication
    val image = metadata.coverHref()?.let { href ->
      try {
        entry(resolve(path, href), 8 * 1024 * 1024)
      } catch (_: Exception) {
        // An absent or malformed cover doesn't invalidate the title or author.
        null
      }
    }
    return BookDetails(metadata.title, metadata.author, image)
  }

  private fun entry(path: String, limit: Int): ByteArray {
    ZipInputStream(open().buffered()).use { zip ->
      val buffer = ByteArray(16384)
      // Bound decompression of skipped entries as well as the requested one.
      var remaining = 48 * 1024 * 1024
      repeat(4096) {
        val entry = zip.nextEntry ?: error("Missing EPUB entry")
        val output = if (entry.name == path) ByteArrayOutputStream() else null
        while (true) {
          val count = zip.read(buffer)
          if (count < 0) break
          remaining -= count
          require(remaining >= 0)
          if (output != null) {
            require(output.size() + count <= limit)
            output.write(buffer, 0, count)
          }
        }
        if (output != null) return output.toByteArray()
      }
      error("Too many EPUB entries")
    }
  }

  private fun parse(bytes: ByteArray, handler: DefaultHandler) {
    // Parse the checked characters directly so the XML declaration cannot
    // switch encodings and bypass the restriction on document types/entities.
    val xml = bytes.toString(Charsets.UTF_8).removePrefix("\uFEFF")
    require("<!DOCTYPE" !in xml && '\u0000' !in xml)
    val parser = SAXParserFactory.newInstance().apply { isNamespaceAware = true }
    parser.newSAXParser().parse(InputSource(StringReader(xml)), handler)
  }

  private class Container : DefaultHandler() {
    var path: String? = null

    override fun startElement(uri: String, local: String, name: String, attrs: Attributes) {
      if (local == "rootfile" && path == null) path = attrs.getValue("full-path")
    }
  }

  private class PackageMetadata : DefaultHandler() {
    var title: String? = null
    var author: String? = null
    private var field: String? = null
    private val text = StringBuilder()
    val items = mutableMapOf<String, String>()
    val spine = mutableListOf<String>()
    var description: String? = null
    var navigation: String? = null
    private var coverId: String? = null
    private var cover: String? = null

    fun coverHref() = cover ?: items[coverId]

    override fun startElement(uri: String, local: String, name: String, attrs: Attributes) {
      when (local) {
        "itemref" -> attrs.getValue("idref")?.let {
          require(spine.size < 10000)
          spine.add(it)
        }
        "title", "creator", "description" -> {
          if (uri == "http://purl.org/dc/elements/1.1/") {
            field = local
            text.setLength(0)
          }
        }
        "meta" -> if (attrs.getValue("name") == "cover") coverId = attrs.getValue("content")
        "item" -> {
          val href = attrs.getValue("href") ?: return
          val id = attrs.getValue("id") ?: return
          items[id] = href
          if (attrs.getValue("media-type") == "application/x-dtbncx+xml" && navigation == null) navigation = href
          if ("nav" in attrs.getValue("properties").orEmpty().split(' ')) navigation = href
          if ("cover-image" in attrs.getValue("properties").orEmpty().split(Regex("\\s+"))) {
            cover = href
          }
        }
      }
    }

    override fun characters(chars: CharArray, start: Int, length: Int) {
      if (field != null && text.length < 512) text.append(chars, start, minOf(length, 512 - text.length))
    }

    override fun endElement(uri: String, local: String, name: String) {
      if (local != field) return
      val value = text.trim().toString().ifEmpty { null }
      if (local == "description" && description == null) description = value
      if (local == "title" && title == null) title = value
      if (local == "creator" && author == null) author = value
      field = null
    }
  }
}
