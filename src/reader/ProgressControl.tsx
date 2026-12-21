import { useRef, useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
} from 'react-native';
import { pageLabel, type PageCount, type Pagination } from './pagination';
import type { Theme } from '../theme/themes';
import { displayPercent } from './location';

type Drag = {
  pageX: number;
  origin: number;
  last: number;
};

function clamp(value: number) {
  return Math.min(1, Math.max(0, value));
}

export function ProgressControl({
  theme,
  pagination,
  pages,
  progress,
  jump,
}: {
  theme: Theme;
  pagination: Pagination;
  pages: PageCount;
  progress: number;
  jump: (position: string) => Promise<void>;
}) {
  const [preview, setPreview] = useState<number>();
  const width = useRef(0);
  const drag = useRef<Drag | undefined>(undefined);
  const seeking = useRef(false);
  const value = preview ?? progress;
  const percent = displayPercent(value);
  const label = pageLabel(
    value === progress
      ? pages
      : pagination.at(pagination.seek(value), value >= 1),
  );
  function cancel() {
    drag.current = undefined;
    setPreview(undefined);
  }
  function begin({ nativeEvent: e }: GestureResponderEvent) {
    if (seeking.current || !width.current || e.touches.length !== 1) return;
    // The track owns the touch. Use local coordinates only once, before
    // the thumb moves, then follow the finger relative to that starting point.
    const grab = Math.abs(e.locationX - progress * width.current) <= 8;
    const origin = grab ? progress : clamp(e.locationX / width.current);
    drag.current = { pageX: e.pageX, origin, last: origin };
    setPreview(origin);
  }
  function move({ nativeEvent: e }: GestureResponderEvent) {
    const start = drag.current;
    if (!start) return;
    if (e.touches.length !== 1 || !width.current) return cancel();
    const next = clamp(start.origin + (e.pageX - start.pageX) / width.current);
    if (start.last === next) return;
    start.last = next;
    setPreview(next);
  }
  async function seek(to: number) {
    if (seeking.current) return;
    const target = clamp(to);
    if (target === progress) return cancel();
    seeking.current = true;
    setPreview(target);
    try {
      // Keep the destination visible while the old position is being saved.
      await jump(pagination.seek(target));
    } finally {
      seeking.current = false;
      cancel();
    }
  }
  function release() {
    const current = drag.current;
    drag.current = undefined;
    if (current) return seek(current.last);
  }
  return (
    <View style={styles.frame}>
      <View style={styles.row}>
        <Text numberOfLines={1} style={[styles.label, { color: theme.text }]}>
          {label}
        </Text>
        <Text style={{ color: theme.text }}>{percent}%</Text>
      </View>
      <View
        testID="reader-seek"
        pointerEvents="box-only"
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Reading progress"
        accessibilityValue={{
          min: 0,
          max: 100,
          now: percent,
          text: label + ' · ' + percent + '%',
        }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={e =>
          seek(
            value + (e.nativeEvent.actionName === 'increment' ? 0.01 : -0.01),
          )
        }
        style={styles.track}
        onLayout={e => {
          if (drag.current && width.current !== e.nativeEvent.layout.width)
            cancel();
          width.current = e.nativeEvent.layout.width;
        }}
        onStartShouldSetResponder={() => width.current > 0 && !seeking.current}
        onResponderGrant={begin}
        onResponderMove={move}
        onResponderRelease={release}
        onResponderTerminate={cancel}
      >
        <View
          pointerEvents="none"
          style={[styles.rail, { backgroundColor: theme.background }]}
        >
          <View
            style={[
              styles.bar,
              { width: `${value * 100}%`, backgroundColor: theme.accent },
            ]}
          />
          <View
            style={[
              styles.thumb,
              { left: `${value * 100}%`, backgroundColor: theme.accent },
            ]}
          />
        </View>
      </View>
    </View>
  );
}
const styles = StyleSheet.create({
  frame: { paddingHorizontal: 20, paddingTop: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  label: { flex: 1 },
  track: { height: 44, justifyContent: 'center' },
  rail: { height: 4, borderRadius: 2 },
  bar: { height: 4, borderRadius: 2 },
  thumb: {
    position: 'absolute',
    width: 16,
    height: 16,
    borderRadius: 8,
    top: -6,
    marginLeft: -8,
  },
});
