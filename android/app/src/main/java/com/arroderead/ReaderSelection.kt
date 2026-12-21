package com.arroderead

import android.view.ActionMode
import android.view.Menu
import android.view.MenuItem
import android.view.ViewTreeObserver
import android.widget.TextView

// Keep Android word boundaries and draggable handles. ArrodeRead places the
// same palette above the selection as on PDF pages. Text offsets are UTF-16.
internal class ReaderSelection(
    private val view: TextView,
    private val send: (ActionMode, Int, String, Double) -> Unit
) : ActionMode.Callback, ViewTreeObserver.OnPreDrawListener {
  private var active: ActionMode? = null
  private var start = -1
  private var end = -1
  private var top = Int.MIN_VALUE
  private val location = IntArray(2)

  override fun onCreateActionMode(mode: ActionMode, menu: Menu): Boolean {
    // TextView requires an initial action to start selection. Clear the system
    // actions in prepare, once Android has accepted the mode.
    active = mode
    view.viewTreeObserver.addOnPreDrawListener(this)
    onPreDraw()
    return true
  }

  override fun onPrepareActionMode(mode: ActionMode, menu: Menu): Boolean {
    menu.clear()
    return true
  }

  override fun onPreDraw(): Boolean {
    val mode = active ?: return true
    val layout = view.layout ?: return true
    val a = minOf(view.selectionStart, view.selectionEnd)
    val b = maxOf(view.selectionStart, view.selectionEnd)
    if (a < 0 || b <= a || b > view.text.length) return true
    view.getLocationInWindow(location)
    // getLocationInWindow already includes the reader transform. Apply
    // the same magnification to the local distance down to the selected line.
    var scale = 1f
    var parent: android.view.View? = view
    while (parent != null) {
      scale *= parent.scaleY
      parent = parent.parent as? android.view.View
    }
    val lineTop = view.totalPaddingTop + layout.getLineTop(layout.getLineForOffset(a))
    val y = location[1] + (lineTop * scale).toInt()
    if (a != start || b != end || y != top) {
      start = a
      end = b
      top = y
      send(mode, a, view.text.subSequence(a, b).toString(), y / view.resources.displayMetrics.density.toDouble())
    }
    return true
  }

  override fun onActionItemClicked(mode: ActionMode, item: MenuItem) = false

  override fun onDestroyActionMode(mode: ActionMode) {
    if (view.viewTreeObserver.isAlive) view.viewTreeObserver.removeOnPreDrawListener(this)
    active = null
    start = -1
    send(mode, 0, "", 0.0)
  }
}
