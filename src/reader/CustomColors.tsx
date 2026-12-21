import { useRef, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type GestureResponderEvent,
} from 'react-native';
import type { Theme } from '../theme/themes';
import { fromHex, toHex, type HSV } from './color';
import { isColor, readable, type ReaderPreferences } from './preferences';

type Target = 'paper' | 'ink';
type Props = {
  theme: Theme;
  settings: ReaderPreferences;
  font?: string;
  update: (patch: Partial<ReaderPreferences>, held?: boolean) => void;
  lock: (held: boolean) => void;
};

export function CustomColors({ theme, settings, font, update, lock }: Props) {
  const [target, setTarget] = useState<Target>('paper');
  const [colors, setColors] = useState(() => ({
    paper: { hex: settings.paper, hsv: fromHex(settings.paper) },
    ink: { hex: settings.ink, hsv: fromHex(settings.ink) },
  }));
  const paper = colors.paper.hex;
  const ink = colors.ink.hex;
  const valid = readable(paper, ink);

  // Keep incomplete and low-contrast edits local so both colors can be
  // adjusted in either order without ever making the book unreadable.
  function edit(key: Target, hex: string, hsv: HSV, held?: boolean) {
    const next = { ...colors, [key]: { hex, hsv } };
    setColors(next);
    const pair = { paper: next.paper.hex, ink: next.ink.hex };
    if (readable(pair.paper, pair.ink)) update(pair, held);
    else if (held === false) update({}); // Finish a drag at the last readable pair.
  }

  return (
    <View style={styles.editor}>
      <View style={styles.fields}>
        {(['paper', 'ink'] as const).map(key => {
          const { hex, hsv } = colors[key];
          const name = key === 'paper' ? 'Paper' : 'Text';
          const selected = target === key;
          return (
            <View
              key={key}
              style={[
                styles.field,
                { backgroundColor: theme.background },
                selected && { borderColor: theme.accent },
              ]}
            >
              <Pressable
                accessibilityRole="radio"
                accessibilityLabel={'Pick ' + name.toLowerCase() + ' color'}
                accessibilityState={{ checked: selected }}
                onPress={() => setTarget(key)}
                style={styles.tab}
              >
                <View
                  style={[
                    styles.swatch,
                    { backgroundColor: toHex(hsv), borderColor: theme.text },
                  ]}
                />
                <Text style={{ color: theme.text }}>{name}</Text>
              </Pressable>
              <TextInput
                accessibilityLabel={
                  key === 'paper' ? 'Background color' : 'Text color'
                }
                maxLength={7}
                autoCorrect={false}
                autoCapitalize="characters"
                value={hex}
                onFocus={() => setTarget(key)}
                onChangeText={v =>
                  edit(key, v, isColor(v) ? fromHex(v, hsv) : hsv)
                }
                style={[styles.input, { color: theme.text }]}
              />
            </View>
          );
        })}
      </View>
      <ColorDiagram
        value={colors[target].hsv}
        lock={lock}
        change={(hsv, held) => edit(target, toHex(hsv), hsv, held)}
      />
      <View
        style={[
          styles.sample,
          { backgroundColor: valid ? paper : settings.paper },
        ]}
      >
        <Text
          style={[
            styles.sentence,
            {
              color: valid ? ink : settings.ink,
              fontFamily: settings.font === 'custom' ? font : settings.font,
            },
          ]}
        >
          The first light fell across the page.
        </Text>
      </View>
      {!valid && (
        <Text style={{ color: theme.text }} accessibilityRole="alert">
          {isColor(paper) && isColor(ink)
            ? 'Choose more contrast between paper and text. The last readable pair is still in use.'
            : 'Enter a color in #RRGGBB format.'}
        </Text>
      )}
    </View>
  );
}

const clamp = (n: number) => Math.max(0, Math.min(1, n));

export function ColorDiagram({
  value,
  lock,
  change,
}: {
  value: HSV;
  lock: Props['lock'];
  change: (value: HSV, held: boolean) => void;
}) {
  const sizes = useRef({
    hue: { width: 0, height: 0 },
    shade: { width: 0, height: 0 },
  });
  const latest = useRef(value);
  function surface(kind: 'shade' | 'hue') {
    const hue = kind === 'hue';
    function pick(event: GestureResponderEvent, held: boolean) {
      const { width, height } = sizes.current[kind];
      if (!width || !height) {
        if (!held) change(latest.current, false);
        return;
      }
      const x = clamp(event.nativeEvent.locationX / width);
      const y = clamp(event.nativeEvent.locationY / height);
      const next = hue
        ? { ...value, hue: y * 360 }
        : { ...value, saturation: x, value: 1 - y };
      latest.current = next;
      change(next, held);
    }
    const actions = [{ name: 'increment' }, { name: 'decrement' }];
    return (
      <View
        style={hue ? styles.strip : styles.square}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={hue ? 'Hue' : 'Saturation and brightness'}
        accessibilityValue={{
          text: hue
            ? Math.round(value.hue) + ' degrees'
            : Math.round(value.saturation * 100) +
              '% saturation, ' +
              Math.round(value.value * 100) +
              '% brightness',
        }}
        accessibilityActions={
          hue
            ? actions
            : [
                ...actions,
                { name: 'lighter', label: 'Lighter' },
                { name: 'darker', label: 'Darker' },
              ]
        }
        onAccessibilityAction={({ nativeEvent: { actionName } }) => {
          const delta = actionName === 'increment' ? 1 : -1;
          if (hue)
            change(
              { ...value, hue: (360 + value.hue + delta * 10) % 360 },
              false,
            );
          else if (actionName === 'lighter' || actionName === 'darker')
            change(
              {
                ...value,
                value: clamp(
                  value.value + (actionName === 'lighter' ? 0.05 : -0.05),
                ),
              },
              false,
            );
          else
            change(
              { ...value, saturation: clamp(value.saturation + delta * 0.05) },
              false,
            );
        }}
        onLayout={e => {
          sizes.current[kind] = e.nativeEvent.layout;
        }}
        onStartShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={e => {
          latest.current = value;
          lock(true);
          pick(e, true);
        }}
        onResponderMove={e => pick(e, true)}
        onResponderRelease={e => {
          lock(false);
          pick(e, false);
        }}
        onResponderTerminate={() => {
          lock(false);
          change(latest.current, false);
        }}
      >
        {hue ? (
          <View pointerEvents="none" style={styles.rainbow} />
        ) : (
          <View
            pointerEvents="none"
            style={[
              styles.white,
              {
                backgroundColor: toHex({
                  hue: value.hue,
                  saturation: 1,
                  value: 1,
                }),
              },
            ]}
          >
            <View style={styles.black} />
          </View>
        )}
        <View
          pointerEvents="none"
          style={[
            styles.marker,
            {
              left: `${hue ? 50 : value.saturation * 100}%`,
              top: hue
                ? `${(value.hue / 360) * 100}%`
                : `${(1 - value.value) * 100}%`,
            },
          ]}
        >
          <View style={styles.inner} />
        </View>
      </View>
    );
  }
  return (
    <View style={styles.diagram}>
      {surface('shade')}
      {surface('hue')}
    </View>
  );
}

const styles = StyleSheet.create({
  editor: { gap: 12 },
  fields: { flexDirection: 'row', gap: 8 },
  field: {
    flex: 1,
    borderWidth: 2,
    borderColor: 'transparent',
    borderRadius: 12,
  },
  tab: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 48,
  },
  swatch: { width: 20, height: 20, borderRadius: 10, borderWidth: 1 },
  input: {
    textAlign: 'center',
    fontFamily: 'monospace',
    minHeight: 48,
    paddingHorizontal: 3,
  },
  sample: { padding: 12, borderRadius: 10 },
  sentence: { fontSize: 17, lineHeight: 24 },
  diagram: {
    flexDirection: 'row',
    alignSelf: 'center',
    width: '100%',
    maxWidth: 250,
    paddingVertical: 6,
    gap: 8,
  },
  square: { flex: 1, aspectRatio: 1 },
  strip: { width: 48 },
  rainbow: {
    ...StyleSheet.absoluteFill,
    marginHorizontal: 9,
    borderRadius: 8,
    backgroundImage:
      'linear-gradient(to bottom, #FF0000, #FFFF00, #00FF00, #00FFFF, #0000FF, #FF00FF, #FF0000)',
  },
  white: {
    ...StyleSheet.absoluteFill,
    borderRadius: 8,
    backgroundImage: 'linear-gradient(to right, #FFFFFF, #FFFFFF00)',
  },
  black: {
    ...StyleSheet.absoluteFill,
    borderRadius: 8,
    backgroundImage: 'linear-gradient(to bottom, #00000000, #000000)',
  },
  marker: {
    position: 'absolute',
    width: 20,
    height: 20,
    borderRadius: 10,
    marginTop: -10,
    marginLeft: -10,
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  inner: { flex: 1, borderRadius: 8, borderWidth: 1, borderColor: '#101010' },
});
