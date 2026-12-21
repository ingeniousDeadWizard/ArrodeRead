import { StyleSheet, Text, View } from 'react-native';
import { MenuRow } from '../library/LibrarySheet';
import type { Theme } from '../theme/themes';
import { ReadingSlider } from './ReadingSlider';

type Props = {
  theme: Theme;
  value: number;
  change: (value: number, preview: boolean) => void;
  lock?: (dragging: boolean) => void;
};

export function ReadingBrightness({ theme, value, change, lock }: Props) {
  const display = value < 0 ? 'System' : Math.round(value * 100) + '%';
  return (
    <View style={styles.group}>
      <Text style={[styles.title, { color: theme.text }]}>
        Brightness · {display}
      </Text>
      <ReadingSlider
        label="Brightness"
        theme={theme}
        min={0.05}
        max={1}
        step={0.05}
        value={value}
        display={display}
        change={change}
        lock={lock}
      />
      <MenuRow
        label="Use system brightness"
        theme={theme}
        selected={value < 0}
        onPress={() => change(-1, false)}
      />
    </View>
  );
}
const styles = StyleSheet.create({
  group: { paddingHorizontal: 10, paddingTop: 10 },
  title: { fontWeight: '600', fontSize: 16 },
});
