package com.arroderead

import android.view.MotionEvent
import android.view.ViewConfiguration
import android.widget.ScrollView
import com.facebook.react.bridge.Arguments
import com.facebook.react.module.annotations.ReactModule
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.UIManagerHelper
import com.facebook.react.uimanager.ViewGroupManager
import com.facebook.react.uimanager.events.Event
import com.facebook.react.uimanager.events.NativeGestureUtil
import com.facebook.react.viewmanagers.ArrodeViewportManagerDelegate
import com.facebook.react.viewmanagers.ArrodeViewportManagerInterface
import com.facebook.react.views.view.ReactViewGroup
import kotlin.math.abs
import kotlin.math.hypot
import kotlin.math.roundToInt

@ReactModule(name = "ArrodeViewport")
class ArrodeViewportManager : ViewGroupManager<ReaderViewport>(), ArrodeViewportManagerInterface<ReaderViewport> {
  private val manager = ArrodeViewportManagerDelegate(this)
  override fun getDelegate() = manager
  override fun getName() = "ArrodeViewport"
  public override fun createViewInstance(context: ThemedReactContext) = ReaderViewport(context)
  override fun setGesturesEnabled(view: ReaderViewport, value: Boolean) { view.gesturesEnabled = value }
  override fun setZoomCommand(view: ReaderViewport, value: String?) = view.command(value)
  override fun getExportedCustomDirectEventTypeConstants() =
      mutableMapOf("topViewportChange" to mutableMapOf("registrationName" to "onViewportChange"))
}

private class ViewportEvent(surface: Int, tag: Int, val scale: Double, val offset: Double,
    val active: Boolean) : Event<ViewportEvent>(surface, tag) {
  override fun getEventName() = "topViewportChange"
  override fun canCoalesce() = false
  override fun getEventData() = Arguments.createMap().apply {
    putDouble("scale", scale)
    putDouble("offset", offset)
    putBoolean("active", active)
  }
}

// The scroll view keeps its original layout. Android handles the ordinary
// vertical drag and fling. Only pinch and sideways pan take over the stream.
class ReaderViewport(private val react: ThemedReactContext) : ReactViewGroup(react) {
  var gesturesEnabled = true
  private val slop = ViewConfiguration.get(react).scaledTouchSlop
  private var downX = 0f
  private var downY = 0f
  private var startX = 0f
  private var startY = 0f
  private var startSpan = 0f
  private var startScale = 1f
  private var horizontal = false
  private var scaling = false
  private var vertical = false
  private val scroll get() = getChildAt(0) as? ScrollView

  private fun emit(view: ScrollView, active: Boolean) {
    val y = view.scrollY / resources.displayMetrics.density
    UIManagerHelper.getEventDispatcher(react)?.dispatchEvent(
        ViewportEvent(UIManagerHelper.getSurfaceId(this), id, view.scaleX.toDouble(), y.toDouble(), active))
  }

  private fun viewportHeight(scale: Float) = (height / scale).roundToInt()
  private fun adjustRange(view: ScrollView, scale: Float) {
    // Padding gives ScrollView enough travel to reach the final line. The
    // extra area is outside the visible viewport after scaling.
    view.clipToPadding = false
    view.setPadding(0, 0, 0, height - viewportHeight(scale))
  }

  private fun applyZoom(view: ScrollView, scale: Float, x: Float, y: Float) {
    val contentHeight = view.getChildAt(0)?.height ?: return
    view.pivotX = 0f
    view.pivotY = 0f
    view.scaleX = scale
    view.scaleY = scale
    view.translationX = x.coerceIn(width * (1f - scale), 0f)
    val end = (contentHeight - viewportHeight(scale)).coerceAtLeast(0)
    val target = y.roundToInt().coerceIn(0, end)
    if (view.scrollY != target) view.scrollTo(0, target)
  }

  override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
    super.onSizeChanged(w, h, oldw, oldh)
    val view = scroll ?: return
    if (oldw == 0 || view.scaleX == 1f) return
    val scale = if (oldw != w) 1f else view.scaleX
    adjustRange(view, scale)
    applyZoom(view, scale, view.translationX, view.scrollY.toFloat())
    emit(view, false)
  }

  // A changing command ID allows repeated double taps in exactly the same spot.
  fun command(value: String?) {
    val view = scroll ?: return
    val parts = value?.split(',') ?: return
    if (parts.size != 3) return
    val density = resources.displayMetrics.density
    val x = (parts[1].toFloatOrNull() ?: return) * density
    val y = (parts[2].toFloatOrNull() ?: return) * density
    val scale = if (x < 0 || view.scaleX > 1f) 1f else 2f
    val left = x - (x - view.translationX) * scale / view.scaleX
    val top = view.scrollY + y / view.scaleY - y / scale
    adjustRange(view, scale)
    applyZoom(view, scale, left, top)
    emit(view, false)
  }

  private fun takeOver(event: MotionEvent, view: ScrollView) {
    val cancel = MotionEvent.obtain(event)
    cancel.action = MotionEvent.ACTION_CANCEL
    super.dispatchTouchEvent(cancel)
    cancel.recycle()
    NativeGestureUtil.notifyNativeGestureStarted(this, event)
    emit(view, true)
  }

  override fun dispatchTouchEvent(event: MotionEvent): Boolean {
    val view = scroll ?: return super.dispatchTouchEvent(event)
    val action = event.actionMasked
    if (action == MotionEvent.ACTION_DOWN) {
      vertical = false
      horizontal = false
      scaling = false
      downX = event.x
      downY = event.y
    }
    if (!gesturesEnabled && !horizontal && !scaling) return super.dispatchTouchEvent(event)
    if (action == MotionEvent.ACTION_POINTER_DOWN && event.pointerCount == 2) {
      if (!scaling && !horizontal) takeOver(event, view)
      scaling = true
      horizontal = false
      startScale = view.scaleX
      startSpan = hypot(event.x - event.getX(1), event.y - event.getY(1)).coerceAtLeast(1f)
      startX = ((event.x + event.getX(1)) / 2f - view.translationX) / startScale
      startY = view.scrollY + (event.y + event.getY(1)) / (2f * startScale)
      // Reserve the maximum range once. Never request layout per sample.
      adjustRange(view, 3f)
    }
    // Keep following the finger still on the glass after a pinch. Changing
    // the anchor here prevents a jump when the first finger lifts.
    if (scaling && action == MotionEvent.ACTION_POINTER_UP && event.pointerCount == 2) {
      val remaining = 1 - event.actionIndex
      downX = event.getX(remaining)
      downY = event.getY(remaining)
      startX = view.translationX
      startY = view.scrollY.toFloat()
    }
    if (action == MotionEvent.ACTION_MOVE) {
      if (scaling && event.pointerCount == 2) {
        val span = hypot(event.x - event.getX(1), event.y - event.getY(1))
        val scale = (startScale * span / startSpan).coerceIn(1f, 3f)
        val x = (event.x + event.getX(1)) / 2f
        val y = (event.y + event.getY(1)) / 2f
        applyZoom(view, scale, x - startX * scale, startY - y / scale)
      } else if (scaling && event.pointerCount == 1) {
        applyZoom(view, view.scaleX, startX + event.x - downX, startY + (downY - event.y) / view.scaleY)
      } else if (!scaling && !vertical && view.scaleX > 1f) {
        val dx = event.x - downX
        val dy = event.y - downY
        if (!horizontal && abs(dy) > slop && abs(dy) >= abs(dx)) vertical = true
        if (!horizontal && abs(dx) > slop && abs(dx) > abs(dy)) {
          takeOver(event, view)
          horizontal = true
          startX = view.translationX
          startY = view.scrollY.toFloat()
        }
        if (horizontal) applyZoom(view, view.scaleX, startX + dx, startY - dy / view.scaleY)
      }
    }
    if (!scaling && !horizontal) return super.dispatchTouchEvent(event)
    if (action == MotionEvent.ACTION_UP || action == MotionEvent.ACTION_CANCEL) {
      if (scaling) adjustRange(view, view.scaleX)
      scaling = false
      horizontal = false
      NativeGestureUtil.notifyNativeGestureEnded(this, event)
      emit(view, false)
    }
    return true
  }
}
