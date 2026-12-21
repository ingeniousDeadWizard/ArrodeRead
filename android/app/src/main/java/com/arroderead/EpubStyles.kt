package com.arroderead

// Only interpret typography the native reader can express. Never execute
// document code, import fonts or fetch URLs from the web.
internal class EpubStyles {
  private val rules = mutableMapOf<String, MutableMap<String, String>>()
  private val attributes = Regex("""\s([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')""")
  private val simple = Regex("""(?:[a-zA-Z][\w-]*)?(?:[.#][\w-]+)?""")
  private val selectors = Regex("""([^{}]+)\{([^{}]*)\}""")
  private val tags = Regex("""<(/?)([A-Za-z][\w:-]*)\b([^<>]*)>""")
  private val whitespace = Regex("""\s+""")

  private fun attributes(source: String) = attributes.findAll(source).associate {
    it.groupValues[1].lowercase() to it.groupValues[2].ifEmpty { it.groupValues[3] }
  }

  private fun declarations(source: String): Map<String, String> = buildMap {
    for (declaration in source.split(';')) {
      val key = declaration.substringBefore(':').trim().lowercase()
      val value = declaration.substringAfter(':', "").substringBefore('!').trim().lowercase()
      if (value.isNotEmpty() && key in properties) put(key, value)
    }
  }

  private fun add(css: String) {
    val clean = css.replace(Regex("""/\*[\s\S]*?\*/"""), "")
    for (rule in selectors.findAll(clean)) {
      val values = declarations(rule.groupValues[2])
      if (values.isEmpty()) continue
      for (part in rule.groupValues[1].split(',')) {
        val selector = part.trim()
        if (selector.isNotEmpty() && selector.length <= 150 && simple.matches(selector)) {
          if (rules.size >= 2048) return
          rules.getOrPut(selector) { mutableMapOf() }.putAll(values)
        }
      }
    }
  }

  private fun styles(tag: String, attrs: Map<String, String>): List<String> {
    val style = mutableMapOf<String, String>()
    fun apply(selector: String) { rules[selector]?.let(style::putAll) }
    apply(tag)
    val classes = attrs["class"].orEmpty().split(whitespace).filter { it.isNotEmpty() }
    for (name in classes) apply(".$name")
    for (name in classes) apply("$tag.$name")
    attrs["id"]?.let { apply("#$it"); apply("$tag#$it") }
    attrs["style"]?.let { style.putAll(declarations(it)) }
    return buildList {
      when (style["font-style"]) {
        "italic", "oblique" -> add("italic")
      }
      when (style["font-weight"]) {
        "bold", "bolder", "600", "700", "800", "900" -> add("bold")
      }
      when (style["text-decoration"]) {
        "underline" -> add("underline")
        "line-through" -> add("strike")
      }
      when (val align = style["text-align"] ?: attrs["align"]?.lowercase()) {
        "center", "right", "justify" -> add(align)
      }
      if (style["text-indent"]?.firstOrNull()?.let { it in '1'..'9' } == true) add("indent")
      if (style["font-size"] in listOf("small", "smaller", "x-small")) add("small")
      if (tag == "code" || tag == "pre") add("code")
    }
  }

  // A pair of inert tags lets Html.TagHandler report exact offsets after
  // Android resolves entities and whitespace, without adding text characters.
  fun apply(html: String, stylesheet: (String) -> String): String {
    var linked = 0
    val css = Regex("""(?is)<style\b[^>]*>(.*?)</style\s*>|<link\b[^>]*>""")
    for (match in css.findAll(html)) {
      if (match.groups[1] != null) add(match.groupValues[1])
      else {
        val attrs = attributes(match.value)
        val href = attrs["href"] ?: continue
        if (attrs["rel"]?.lowercase() != "stylesheet" || linked++ >= 8) continue
        runCatching { stylesheet(href) }.getOrNull()?.let(::add)
      }
    }
    val opening = Regex("""(?i)<body\b[^>]*>""").find(html)
    val body = html.substring(opening?.range?.first ?: 0)
        .replace(Regex("""(?is)<(script|style)\b[^>]*>.*?</\1\s*>"""), "")
    val stack = mutableListOf<Pair<String, List<String>>>()
    return tags.replace(body) { token ->
      val name = token.groupValues[2].lowercase()
      val raw = token.groupValues[3]
      if (name == "image") {
        val attrs = attributes(raw)
        val path = attrs["xlink:href"] ?: attrs["href"]
        if (path != null) return@replace "<img src=\"" + path.replace("\"", "&quot;") + "\">"
      }
      if (name !in containers) return@replace token.value
      if (token.groupValues[1] == "/") {
        if (stack.lastOrNull()?.first != name) return@replace token.value
        val end = stack.removeAt(stack.lastIndex).second.asReversed()
        end.joinToString("") { "</arrode$it>" } + token.value
      } else {
        if (raw.trimEnd().endsWith("/") || stack.size >= 128) return@replace token.value
        val kinds = styles(name, attributes(raw))
        stack.add(name to kinds)
        token.value + kinds.joinToString("") { "<arrode$it>" }
      }
    }
  }

  companion object {
    private val properties = setOf("font-style", "font-weight", "text-decoration", "text-align",
        "text-indent", "font-size")
    private val containers = setOf("body", "div", "section", "p", "span", "a", "li", "blockquote",
        "strong", "em", "i", "b", "code", "pre", "figcaption", "h1", "h2", "h3", "h4", "h5", "h6")
    val kinds = setOf("italic", "bold", "underline", "strike", "center", "right", "justify", "indent",
        "small", "code")
  }
}
