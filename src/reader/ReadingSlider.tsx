import { useRef, useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
} from 'react-native';
import { QuickPress } from '../components/QuickPress';
import type { Theme } from '../theme/themes';

type Props = {
  label: string;
  theme: Theme;
  min: number;
  max: number;
  step: number;
  value: number;
  display: string;
  change: (value: number, preview: boolean) => void;
  lock?: (dragging: boolean) => void;
};

type Touch = {
  pageX: number;
  pageY: number;
  locationX: number;
  horizontal: boolean;
  last: number;
};

const thumb = 18;
const threshold = 6;

export function ReadingSlider({
  label,
  theme,
  min,
  max,
  step,
  value,
  display,
  change,
  lock,
}: Props) {
  const [width, setWidth] = useState(0);
  const touch = useRef<Touch | undefined>(undefined);
  const fraction = Math.max(0, (value - min) / (max - min));
  const travel = Math.max(0, width - thumb);
  function clamp(n: number) {
    return Number(Math.min(max, Math.max(min, n)).toFixed(2));
  }
  function adjust(direction: number) {
    change(clamp(value + step * direction), false);
  }
  function button(increase: boolean) {
    const disabled = increase ? value >= max : value <= min;
    return (
      <QuickPress
        accessibilityRole="button"
        accessibilityLabel={
          (increase ? 'Increase ' : 'Decrease ') + label.toLowerCase()
        }
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={() => adjust(increase ? 1 : -1)}
        style={({ pressed }) => [
          styles.button,
          pressed && { backgroundColor: theme.background },
          disabled && styles.disabled,
        ]}
      >
        <Text style={[styles.symbol, { color: theme.accent }]}>
          {increase ? '+' : '−'}
        </Text>
      </QuickPress>
    );
  }

  function cancel() {
    const start = touch.current;
    touch.current = undefined;
    if (start?.horizontal) {
      lock?.(false);
      change(start.last, false);
    }
  }

  // Wait for intent. A vertical swipe belongs to the sheet for its whole
  // lifetime, even if it crosses another slider on the way up or down.
  function move({ nativeEvent: e }: GestureResponderEvent, released: boolean) {
    const start = touch.current;
    if (!start) return;
    if (!travel || e.touches.length > (released ? 0 : 1)) return cancel();
    const dx = e.pageX - start.pageX;
    const dy = e.pageY - start.pageY;
    if (!start.horizontal) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < threshold) {
        if (!released) return;
      } else if (Math.abs(dy) >= Math.abs(dx)) {
        touch.current = undefined;
        return;
      } else if (!released) {
        start.horizontal = true;
        lock?.(true);
      }
    }
    const x = start.locationX + dx;
    const ratio = (x - thumb / 2) / travel;
    const next = clamp(min + Math.round((ratio * (max - min)) / step) * step);
    if (released) {
      if (start.horizontal) lock?.(false);
      touch.current = undefined;
      change(next, false);
    } else if (next !== start.last) {
      start.last = next;
      change(next, true);
    }
  }

  return (
    <View style={styles.row}>
      {button(false)}
      <View
        accessibilityLabel={label}
        accessible
        accessibilityRole="adjustable"
        accessibilityValue={{
          min,
          max,
          now: Math.max(min, value),
          text: display,
        }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={e =>
          adjust(e.nativeEvent.actionName === 'increment' ? 1 : -1)
        }
        onLayout={e => setWidth(e.nativeEvent.layout.width)}
        onTouchStart={({ nativeEvent: e }) => {
          if (e.touches.length !== 1) return cancel();
          const { pageX, pageY, locationX } = e;
          touch.current = {
            pageX,
            pageY,
            locationX,
            horizontal: false,
            last: value,
          };
        }}
        onTouchMove={e => move(e, false)}
        onTouchEnd={e => move(e, true)}
        onTouchCancel={cancel}
        style={styles.track}
      >
        <View
          pointerEvents="none"
          style={[styles.rail, { backgroundColor: theme.background }]}
        >
          <View
            style={[
              styles.rail,
              { width: `${fraction * 100}%`, backgroundColor: theme.accent },
            ]}
          />
          <View
            style={[
              styles.knob,
              { left: fraction * travel, backgroundColor: theme.accent },
            ]}
          />
        </View>
      </View>
      {button(true)}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  button: {
    width: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
  },
  symbol: { fontSize: 26 },
  disabled: { opacity: 0.35 },
  track: { flex: 1, minHeight: 48, justifyContent: 'center' },
  rail: { height: 5, borderRadius: 3 },
  knob: {
    width: thumb,
    height: thumb,
    position: 'absolute',
    top: (5 - thumb) / 2,
    borderRadius: thumb / 2,
  },
});
