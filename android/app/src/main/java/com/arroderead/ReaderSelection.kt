package com.arroderead

import android.view.ActionMode
import android.view.Menu
import android.view.MenuItem
import android.widget.TextView

// Android owns the selection handles, word boundaries and floating toolbar.
// Offsets are UTF-16 in TextView and in JS, including surrogate pairs.
internal class ReaderSelection(
    private val view: TextView,
    private val send: (String, Int, String) -> Unit
) : ActionMode.Callback {
  private val actions = listOf("Copy", "Quote", "Translate", "Dictionary",
      "Highlight", "Underline", "Add note", "Share", "Web search", "Select all")

  override fun onCreateActionMode(mode: ActionMode, menu: Menu): Boolean {
    menu.clear()
    actions.forEachIndexed { i, action ->
      menu.add(Menu.NONE, i + 1, i, action).setShowAsAction(
          if (i < 4) MenuItem.SHOW_AS_ACTION_IF_ROOM else MenuItem.SHOW_AS_ACTION_NEVER)
    }
    return true
  }

  override fun onActionItemClicked(mode: ActionMode, item: MenuItem): Boolean {
    val action = actions.getOrNull(item.itemId - 1) ?: return false
    if (action == "Select all") return view.onTextContextMenuItem(android.R.id.selectAll)
    val a = minOf(view.selectionStart, view.selectionEnd)
    val b = maxOf(view.selectionStart, view.selectionEnd)
    if (a >= 0 && b > a && b <= view.text.length) {
      send(action, a, view.text.subSequence(a, b).toString())
    }
    mode.finish()
    return true
  }

  override fun onPrepareActionMode(mode: ActionMode, menu: Menu) = false
  override fun onDestroyActionMode(mode: ActionMode) = Unit
}
