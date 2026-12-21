import { useEffect, useRef } from 'react';
import type { GestureResponderEvent } from 'react-native';

export function useReadingGestures(
  pdf: boolean,
  zoom: number,
  resize: (n: number) => void,
  toggle: () => void,
) {
  const start = useRef({ x: 0, y: 0, time: 0, distance: 0, scale: 1 });
  const tap = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(tap.current), []);
  function distance(e: GestureResponderEvent) {
    const [a, b] = e.nativeEvent.touches;
    return a && b ? Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY) : 0;
  }
  return {
    onTouchStart(e: GestureResponderEvent) {
      const { pageX: x, pageY: y } = e.nativeEvent;
      const pinch = distance(e);
      if (pinch) {
        clearTimeout(tap.current);
        tap.current = undefined;
      }
      start.current = {
        x,
        y,
        time: Date.now(),
        distance: pinch,
        scale: 1 + zoom * 0.5,
      };
    },
    onTouchMove(e: GestureResponderEvent) {
      const prev = start.current;
      const { pageX, pageY } = e.nativeEvent;
      if (Math.hypot(pageX - prev.x, pageY - prev.y) > 8) prev.time = 0;
      const d = distance(e);
      if (pdf && prev.distance > 0 && d > 0) {
        const next = Math.round(((prev.scale * d) / prev.distance - 1) * 8) / 4;
        resize(Math.min(4, Math.max(0, next)));
      }
    },
    onTouchCancel() {
      start.current.time = 0;
    },
    onTouchEnd(e: GestureResponderEvent) {
      const prev = start.current;
      if (
        prev.distance ||
        e.nativeEvent.touches.length ||
        Date.now() - prev.time > 260
      )
        return;
      if (!pdf) {
        toggle();
        return;
      }
      if (tap.current) {
        clearTimeout(tap.current);
        tap.current = undefined;
        resize(zoom ? 0 : 2);
      } else
        tap.current = setTimeout(() => {
          tap.current = undefined;
          toggle();
        }, 170);
    },
  };
}
