package com.arroderead

import java.io.ByteArrayOutputStream
import java.util.Base64
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream

// Self-contained JVM checks. Use synthetic books only.
private fun archive(entries: Map<String, String>): ByteArray {
  val output = ByteArrayOutputStream()
  ZipOutputStream(output).use { zip ->
    for ((path, value) in entries) {
      zip.putNextEntry(ZipEntry(path))
      zip.write(value.toByteArray())
      zip.closeEntry()
    }
  }
  return output.toByteArray()
}

private fun fictionBook(zipped: Boolean) {
  val source = """<FictionBook xmlns:l="http://www.w3.org/1999/xlink"><description><title-info>
    <annotation><p>Один.</p><p>Два.</p></annotation><coverpage><image l:href="#cover"/></coverpage>
    </title-info></description><body><title><p>Author</p><p>Title</p></title><section><subtitle>* * *</subtitle><p>Our <strong>book</strong><image l:href="#pic"/><emphasis>again</emphasis>.</p></section></body>
    <binary id="cover">YWJj</binary><binary id="pic">YWJjZA==</binary><binary id="other">???</binary></FictionBook>"""
  val bytes = if (zipped) archive(mapOf("folder/Book.FB2" to source)) else source.toByteArray()
  val doc = BookFb2 { Base64.getDecoder().decode(it) }.publication(bytes.inputStream(), zipped) {
    "file:///" + it.size
  }
  check(doc.annotation == "Один.\nДва.")
  check(doc.coverUri == "file:///3")
  // Closing both the last paragraph and title produced two breaks each
  // in the original reader. Existing highlights include all four offsets.
  check(doc.text == "Author\n\nTitle\n\n\n\n* * *Our bookagain.")
  val spans = doc.section(0, doc.text.length)
  check(spans.first() == BookRange(0, 0, "image", "file:///3"))
  check(spans.any { it.kind == "heading" && it.start == 0 })
  for ((kind, expected) in mapOf("subtitle" to "* * *", "bold" to "book", "italic" to "again")) {
    val span = spans.single { it.kind == kind }
    check(doc.text.substring(span.start, span.end) == expected)
  }
  val split = doc.text.indexOf("again")
  check(doc.section(0, split).none { it.value == "file:///4" })
  check(doc.section(split, doc.text.length).first() == BookRange(0, 0, "image", "file:///4"))
  check(doc.section(split - 1, split + 1).contains(BookRange(0, 1, "bold")))
}

private fun epub() {
  val files = mutableMapOf(
      "META-INF/container.xml" to """<container><rootfile full-path="book/package.opf"/></container>""",
      "book/package.opf" to """<package><manifest><item id="text" href="text/one.xhtml"/></manifest><spine><itemref idref="text"/></spine></package>""",
      "book/text/one.xhtml" to """<html><head><link href="../text.css" rel="stylesheet"/><style>.em {font-style:italic}</style></head><body><p class="title">Heading</p><p class="em" style="text-indent: 1em">Story</p><svg><image xlink:href = "../art/0.jpg"/></svg><script>ignore</script></body></html>""",
      "book/text.css" to "p.title { text-align: center; font-weight: 700 }")
  repeat(16) { files["book/art/$it.jpg"] = "picture$it" }
  val bytes = archive(files)
  var opens = 0
  val book = BookEpub { opens++; bytes.inputStream() }
  val body = EpubStyles().apply(checkNotNull(book.section(0).html)) { book.stylesheet(0, it) }
  check("<arrodecenter>" in body && "<arrodebold>" in body && "<arrodeitalic>" in body)
  check("<arrodeindent>" in body && "<img src=\"../art/0.jpg\">" in body && "ignore" !in body)
  val before = opens
  val images = mutableMapOf<String, String>()
  val paths = (0..15).map { "../art/$it.jpg" }.toSet()
  book.illustrations(0, paths + setOf("https://example.invalid", "../../../../oops", "../missing")) {
      path, data -> images[path] = data.decodeToString()
  }
  check(opens == before + 1 && images.keys == paths && images["../art/15.jpg"] == "picture15")
  check(runCatching { book.stylesheet(0, "file:///unavailable") }.isFailure)
}

fun main() {
  fictionBook(false)
  fictionBook(true)
  epub()
  println("FB2, FB2.ZIP, stable offsets, EPUB illustration batching and styles passed")
}
