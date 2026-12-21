import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { Theme } from '../theme/themes';
import { ColorDiagram } from './CustomColors';
import { fromHex, toHex } from './color';
import { isColor, readable } from './preferences';
import { shades } from './marks';

type Props = {
  theme: Theme;
  initial?: string;
  text: string;
  lock: (held: boolean) => void;
  change: (color: string) => void;
};

export function HighlightPicker({ theme, initial, text, lock, change }: Props) {
  const [value, setValue] = useState(() =>
    fromHex(initial && isColor(initial) ? initial : shades[0][1]),
  );
  const color = toHex(value);
  const ink = readable(color, '#000000') ? '#000000' : '#FFFFFF';
  return (
    <View style={styles.picker}>
      <Text
        numberOfLines={1}
        style={[styles.preview, { backgroundColor: color, color: ink }]}
      >
        {text}
      </Text>
      <ColorDiagram
        value={value}
        lock={lock}
        change={next => {
          setValue(next);
          change(toHex(next));
        }}
      />
      <Text style={[styles.hex, { color: theme.text }]}>{color}</Text>
    </View>
  );
}

export function ColorWheel() {
  return <View style={styles.wheel} />;
}

const styles = StyleSheet.create({
  picker: { alignItems: 'center', gap: 6, paddingTop: 12 },
  preview: {
    maxWidth: '94%',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
    fontSize: 16,
  },
  hex: { fontFamily: 'monospace', fontSize: 14 },
  wheel: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundImage:
      'linear-gradient(to right, #FF8484, #FFE06B, #7EE5A0, #81CCFF, #D5A2FF)',
  },
});
