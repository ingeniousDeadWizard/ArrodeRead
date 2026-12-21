import { StyleSheet, Text, View } from 'react-native';
import { QuickPress } from '../components/QuickPress';
import { ReadingSlider } from '../reader/ReadingSlider';
import {
  defaults,
  readingColors,
  typefaces,
  type ReadingStyle,
} from '../reader/preferences';
import type { Theme } from '../theme/themes';

type Props = {
  theme: Theme;
  value: ReadingStyle;
  change: (next: ReadingStyle) => void;
  lock: (dragging: boolean) => void;
};

const palettes = ['App', 'Paper', 'Sage', 'Midnight'] as const;
const fonts = ['sans-serif', 'serif', 'sans-serif-condensed'] as const;

export function ReadingPreview({ theme, value, change, lock }: Props) {
  const settings = { ...defaults, ...value };
  const page = readingColors(theme, settings);
  const text = { color: theme.text };

  return (
    <View style={styles.editor}>
      <View
        style={[
          styles.page,
          { backgroundColor: page.background, borderColor: theme.surface },
        ]}
      >
        <View style={[styles.ribbon, { backgroundColor: page.accent }]} />
        <Text style={[styles.chapter, { color: page.accent }]}>
          Chapter One
        </Text>
        <Text
          numberOfLines={3}
          style={{
            color: page.text,
            fontFamily: value.font,
            fontSize: value.size,
            lineHeight: value.size * settings.spacing,
          }}
        >
          The rain had stopped. She turned the page.
        </Text>
      </View>
      <Text style={[styles.caption, text]}>Page color</Text>
      <View
        style={styles.row}
        accessibilityRole="radiogroup"
        accessibilityLabel="Page color"
      >
        {palettes.map(palette => {
          const colors = readingColors(theme, { ...settings, palette });
          const selected = palette === value.palette;
          return (
            <QuickPress
              key={palette}
              accessibilityLabel={'Page color ' + palette}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              onPress={() => change({ ...value, palette })}
              style={[
                styles.option,
                {
                  backgroundColor: colors.background,
                  borderColor: selected ? theme.accent : theme.surface,
                },
              ]}
            >
              <Text style={[styles.label, { color: colors.text }]}>
                {palette}
              </Text>
            </QuickPress>
          );
        })}
      </View>
      <Text style={[styles.caption, text]}>Typeface</Text>
      <View
        style={styles.row}
        accessibilityRole="radiogroup"
        accessibilityLabel="Typeface"
      >
        {fonts.map(font => {
          const selected = font === value.font;
          return (
            <QuickPress
              key={font}
              accessibilityLabel={'Typeface ' + typefaces[font]}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              onPress={() => change({ ...value, font })}
              style={[
                styles.option,
                { backgroundColor: selected ? theme.accent : theme.surface },
              ]}
            >
              <Text
                style={[
                  styles.label,
                  {
                    fontFamily: font,
                    color: selected ? theme.background : theme.text,
                  },
                ]}
              >
                {typefaces[font]}
              </Text>
            </QuickPress>
          );
        })}
      </View>
      <Text style={[styles.caption, text]}>Font size · {value.size}</Text>
      <View style={[styles.slider, { backgroundColor: theme.surface }]}>
        <ReadingSlider
          theme={theme}
          label="Font size"
          min={14}
          max={28}
          step={1}
          value={value.size}
          display={String(value.size)}
          change={size => change({ ...value, size })}
          lock={lock}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  editor: { width: '100%', maxWidth: 400, gap: 8 },
  page: {
    minHeight: 192,
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 18,
    paddingVertical: 14,
    justifyContent: 'center',
  },
  ribbon: {
    position: 'absolute',
    top: 0,
    right: 22,
    width: 10,
    height: 26,
    borderBottomLeftRadius: 3,
    borderBottomRightRadius: 3,
  },
  chapter: {
    fontSize: 16,
    fontStyle: 'italic',
    fontFamily: 'serif',
    marginBottom: 6,
  },
  caption: { fontSize: 15, fontWeight: '600', marginTop: 8 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  option: {
    flexGrow: 1,
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: 8,
    borderWidth: 2,
    borderColor: 'transparent',
    borderRadius: 12,
  },
  label: { textAlign: 'center', fontSize: 15 },
  slider: { borderRadius: 12 },
});
