package com.arroderead

import android.graphics.*
import android.view.MotionEvent
import android.view.View
import com.facebook.react.bridge.Arguments
import com.facebook.react.module.annotations.ReactModule
import com.facebook.react.uimanager.SimpleViewManager
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.UIManagerHelper
import com.facebook.react.uimanager.events.Event
import com.facebook.react.viewmanagers.ArrodeInkManagerDelegate
import com.facebook.react.viewmanagers.ArrodeInkManagerInterface
import org.json.JSONArray
import kotlin.math.*

@ReactModule(name = "ArrodeInk")
class ArrodeInkManager : SimpleViewManager<InkView>(), ArrodeInkManagerInterface<InkView> {
  private val manager = ArrodeInkManagerDelegate(this)
  override fun getDelegate() = manager
  override fun getName() = "ArrodeInk"
  public override fun createViewInstance(context: ThemedReactContext) = InkView(context)
  override fun setPaths(view: InkView, value: String?) = view.load(value)
  override fun setTool(view: InkView, value: String?) { view.tool = value.orEmpty() }
  override fun setShade(view: InkView, value: String?) { view.shade = value ?: "#FFB431" }
  override fun setWeight(view: InkView, value: Int) { view.weight = value.coerceIn(1, 12) }
  override fun getExportedCustomDirectEventTypeConstants() =
      mutableMapOf("topStroke" to mutableMapOf("registrationName" to "onStroke"))
}

private class StrokeEvent(surface: Int, tag: Int, val stroke: String) : Event<StrokeEvent>(surface, tag) {
  override fun getEventName() = "topStroke"
  override fun canCoalesce() = false
  override fun getEventData() = Arguments.createMap().apply { putString("stroke", stroke) }
}

// Store points in page units. A note stays in the same place at any zoom.
class InkView(private val react: ThemedReactContext) : View(react) {
  var tool = ""
  var weight = 3
  var shade = "#FFB431"
  private val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    style = Paint.Style.STROKE
    strokeCap = Paint.Cap.ROUND
    strokeJoin = Paint.Join.ROUND
  }
  private val clear = PorterDuffXfermode(PorterDuff.Mode.CLEAR)
  private val path = Path()
  private var paths = JSONArray()
  private var current: JSONArray? = null

  fun load(value: String?) {
    paths = runCatching { JSONArray(value ?: "[]") }.getOrDefault(JSONArray())
    invalidate()
  }

  override fun onTouchEvent(event: MotionEvent): Boolean {
    if (tool.isEmpty() || width <= 0 || height <= 0) return false
    if (event.actionMasked == MotionEvent.ACTION_CANCEL || event.pointerCount > 1) {
      current = null
      invalidate()
      return true
    }
    if (event.actionMasked == MotionEvent.ACTION_DOWN) {
      parent.requestDisallowInterceptTouchEvent(true)
      current = JSONArray().put(tool).put(shade).put(weight)
    }
    val line = current ?: return true
    if (line.length() < 8195) {
      if (tool != "Pen" && tool != "Eraser" && line.length() >= 7) {
        line.remove(6)
        line.remove(5)
      }
      line.put((event.x / width * 10000).roundToInt().coerceIn(0, 10000))
      line.put((event.y / height * 10000).roundToInt().coerceIn(0, 10000))
    }
    if (event.actionMasked == MotionEvent.ACTION_UP) {
      parent.requestDisallowInterceptTouchEvent(false)
      current = null
      paths.put(line)
      UIManagerHelper.getEventDispatcher(react)?.dispatchEvent(
          StrokeEvent(UIManagerHelper.getSurfaceId(this), id, line.toString()))
    }
    invalidate()
    return true
  }

  override fun onDraw(canvas: Canvas) {
    if (paths.length() == 0 && current == null) return
    // Erasing affects only the transparent ink layer, never the PDF image.
    val layer = canvas.saveLayer(0f, 0f, width.toFloat(), height.toFloat(), null)
    for (i in 0 until paths.length()) paths.optJSONArray(i)?.let { drawLine(canvas, it) }
    current?.let { drawLine(canvas, it) }
    canvas.restoreToCount(layer)
  }

  private fun drawLine(canvas: Canvas, line: JSONArray) {
    val last = line.length() - 2
    if (last < 3) return
    fun x(i: Int) = line.optInt(i) * (width / 10000f)
    fun y(i: Int) = line.optInt(i + 1) * (height / 10000f)
    val kind = line.optString(0)
    val w = line.optInt(2).coerceIn(1, 12) * width / 400f
    paint.color = runCatching { Color.parseColor(line.optString(1)) }.getOrDefault(Color.RED)
    paint.alpha = if (kind == "Highlight") 90 else 255
    paint.strokeWidth = when (kind) {
      "Highlight", "Eraser" -> w * 6
      else -> w
    }
    paint.xfermode = if (kind == "Eraser") clear else null
    val a = x(3)
    val b = y(3)
    val c = x(last)
    val d = y(last)
    path.reset()
    path.moveTo(a, b)
    when (kind) {
      "Rectangle" -> canvas.drawRect(min(a,c), min(b,d), max(a,c), max(b,d), paint)
      "Ellipse" -> canvas.drawOval(min(a,c), min(b,d), max(a,c), max(b,d), paint)
      "Star" -> {
        for (i in 0..9) {
          val radius = if (i % 2 == 0) 1f else 0.44f
          val angle = i * Math.PI / 5
          val px = (a+c)/2 + abs(c-a)/2 * radius * sin(angle).toFloat()
          val py = (b+d)/2 - abs(d-b)/2 * radius * cos(angle).toFloat()
          if (i == 0) path.moveTo(px, py) else path.lineTo(px, py)
        }
        path.close()
      }
      "Arrow" -> {
        path.lineTo(c, d)
        val angle = atan2(d-b, c-a)
        for (delta in listOf(-0.55f, 0.55f)) {
          path.moveTo(c, d)
          path.lineTo(c-w*5*cos(angle+delta), d-w*5*sin(angle+delta))
        }
      }
      "Underline", "Strike", "Highlight" -> path.lineTo(c, b)
      else -> for (i in 5..last step 2) path.lineTo(x(i), y(i))
    }
    canvas.drawPath(path, paint)
  }
}
