import { useCallback, useEffect, useRef, useState } from 'react';
import type { GestureResponderEvent, ScrollViewInstance } from 'react-native';
import {
  magnify,
  originalSize,
  type Magnification,
  type Point,
} from './magnification';
import { NativeViewport } from './viewport';

function pinch(e: GestureResponderEvent) {
  const [a, b] = e.nativeEvent.touches;
  if (!a || !b) return;
  const distance = Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY);
  if (!distance) return;
  return { distance, x: (a.pageX + b.pageX) / 2, y: (a.pageY + b.pageY) / 2 };
}

// On older development builds, preview a transform on the existing native
// scroll view. Commit layout and the new scroll offset only on release.
function useZoomPreview() {
  const scroll = useRef<ScrollViewInstance>(null);
  const pending = useRef<Magnification | undefined>(undefined);
  const frame = useRef<number | undefined>(undefined);
  useEffect(
    () => () => {
      if (frame.current != null) cancelAnimationFrame(frame.current);
    },
    [],
  );
  function paint(value: Magnification, vertical: number) {
    scroll.current?.getNativeScrollRef?.()?.setNativeProps({
      style: {
        transform: [
          { translateX: -value.left },
          { translateY: vertical },
          { scale: value.scale },
        ],
      },
    });
  }
  function preview(base: Magnification, next: Magnification) {
    pending.current = next;
    if (frame.current != null) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = undefined;
      const value = pending.current;
      if (value) paint(value, (base.shift - value.shift) * value.scale);
    });
  }
  function finish() {
    if (frame.current != null) cancelAnimationFrame(frame.current);
    frame.current = undefined;
    const value = pending.current;
    pending.current = undefined;
    if (value) paint(value, 0);
    return value;
  }
  return { scroll, preview, finish };
}

export function useReadingGestures(
  width: number,
  doubleTap: boolean,
  toggle: () => void,
  onMagnify: () => void,
) {
  const [zoom, setZoom] = useState(originalSize);
  const [pinching, setPinching] = useState(false);
  const [command, setCommand] = useState('');
  const sequence = useRef(0);
  const { scroll, preview, finish } = useZoomPreview();
  const start = useRef({
    x: 0,
    y: 0,
    time: 0,
    distance: 0,
    base: originalSize,
  });
  const tap = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(tap.current), []);
  const cancelTap = useCallback(() => {
    clearTimeout(tap.current);
    tap.current = undefined;
    start.current.time = 0;
  }, []);
  const reset = useCallback(() => {
    cancelTap();
    setPinching(false);
    start.current.distance = 0;
    if (NativeViewport) setCommand(++sequence.current + ',-1,0');
    setZoom(current =>
      current.scale === 1 ? current : { ...originalSize, shift: current.shift },
    );
  }, [cancelTap]);
  useEffect(() => reset(), [width, reset]);

  function begin(p: Point & { distance: number }) {
    cancelTap();
    start.current = { ...p, base: zoom, time: 0 };
    setPinching(true);
    onMagnify();
  }
  function endGesture() {
    const value = finish();
    if (value) setZoom(value);
    start.current.base = originalSize;
    start.current.distance = 0;
    setPinching(false);
  }
  const handlers = {
    onStartShouldSetResponderCapture: (e: GestureResponderEvent) =>
      !NativeViewport && e.nativeEvent.touches.length > 1,
    onMoveShouldSetResponderCapture(e: GestureResponderEvent) {
      if (NativeViewport || zoom.scale === 1) return false;
      const dx = Math.abs(e.nativeEvent.pageX - start.current.x);
      const dy = Math.abs(e.nativeEvent.pageY - start.current.y);
      return dx > 8 && dx > dy;
    },
    onTouchStart(e: GestureResponderEvent) {
      const p = pinch(e);
      if (p) {
        if (!NativeViewport) begin(p);
        else cancelTap();
      } else
        start.current = {
          x: e.nativeEvent.pageX,
          y: e.nativeEvent.pageY,
          time: Date.now(),
          distance: 0,
          base: zoom,
        };
    },
    onTouchMove(e: GestureResponderEvent) {
      const prev = start.current;
      const p = !NativeViewport && pinch(e);
      if (p) {
        if (!prev.distance) begin(p);
        else
          preview(
            prev.base,
            magnify(prev.base, p.distance / prev.distance, prev, p, width),
          );
        return;
      }
      if (prev.distance) return;
      const dx = e.nativeEvent.pageX - prev.x,
        dy = e.nativeEvent.pageY - prev.y;
      if (Math.hypot(dx, dy) <= 8) return;
      cancelTap();
      if (
        !NativeViewport &&
        prev.base.scale > 1 &&
        Math.abs(dx) > Math.abs(dy)
      ) {
        preview(
          prev.base,
          magnify(prev.base, 1, prev, { x: prev.x + dx, y: prev.y }, width),
        );
      }
    },
    onTouchCancel() {
      cancelTap();
      if (!NativeViewport) endGesture();
    },
    onTouchEnd(e: GestureResponderEvent) {
      const prev = start.current;
      const multi = !!prev.distance;
      if (!NativeViewport && e.nativeEvent.touches.length < 2) endGesture();
      if (
        multi ||
        e.nativeEvent.touches.length ||
        !prev.time ||
        Date.now() - prev.time > 260
      )
        return;
      if (!doubleTap) {
        toggle();
        return;
      }
      if (tap.current) {
        cancelTap();
        onMagnify();
        if (NativeViewport)
          setCommand([++sequence.current, prev.x, prev.y].join(','));
        else
          setZoom(
            magnify(
              zoom,
              zoom.scale === 1 ? 2 : 1 / zoom.scale,
              prev,
              prev,
              width,
            ),
          );
      } else
        tap.current = setTimeout(() => {
          tap.current = undefined;
          toggle();
        }, 170);
    },
  };
  const nativeScale = useCallback(
    (scale: number, active: boolean) => {
      cancelTap();
      if (active) onMagnify();
      else
        setZoom(current =>
          current.scale === scale ? current : { ...originalSize, scale },
        );
    },
    [cancelTap, onMagnify],
  );
  return {
    handlers,
    cancelTap,
    zoom,
    pinching,
    reset,
    scroll,
    nativeScale,
    command,
  };
}
