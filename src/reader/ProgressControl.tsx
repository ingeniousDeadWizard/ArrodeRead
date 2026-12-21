import { useRef, useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
} from 'react-native';
import type { BookSection } from '../documents/NativeBookCatalog';
import type { Theme } from '../theme/themes';
import { displayPercent, seekPosition } from './location';

export function ProgressControl({
  theme,
  section,
  index,
  progress,
  pdf,
  jump,
}: {
  theme: Theme;
  section: BookSection;
  index: number;
  progress: number;
  pdf: boolean;
  jump: (position: string) => void;
}) {
  const [preview, setPreview] = useState<number>();
  const width = useRef(0);
  const value = preview ?? progress;
  const page =
    preview == null
      ? index
      : Math.min(section.count - 1, Math.floor(value * section.count));
  const percent = displayPercent(value);
  const label = pdf
    ? 'Page ' + (page + 1) + ' of ' + section.count
    : section.headings?.[page] ?? 'Reading progress';
  function point(event: GestureResponderEvent) {
    return Math.min(
      1,
      Math.max(0, event.nativeEvent.locationX / Math.max(1, width.current)),
    );
  }
  function seek(to: number) {
    setPreview(undefined);
    jump(seekPosition(to, section.count));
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
          width.current = e.nativeEvent.layout.width;
        }}
        onStartShouldSetResponder={() => true}
        onResponderGrant={e => setPreview(point(e))}
        onResponderMove={e => setPreview(point(e))}
        onResponderRelease={e => seek(point(e))}
        onResponderTerminate={() => setPreview(undefined)}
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
