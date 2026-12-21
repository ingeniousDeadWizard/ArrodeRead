import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { LibrarySheet, MenuRow } from '../library/LibrarySheet';
import type { Theme } from '../theme/themes';
import device from './NativeReaderDevice';
import { defaults, readable, type ReaderPreferences } from './preferences';

type Props = {
  theme: Theme;
  pdf: boolean;
  settings: ReaderPreferences;
  apply: (p: ReaderPreferences) => void;
  setFont: (family: string) => void;
  close: () => void;
};

export function ReadingSettings({
  theme,
  pdf,
  settings,
  apply,
  setFont,
  close,
}: Props) {
  const [draft, setDraft] = useState(settings);
  const [pendingFont, setPendingFont] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const color = { color: theme.text };
  const valid = draft.palette !== 'Custom' || readable(draft.paper, draft.ink);
  function change<K extends keyof ReaderPreferences>(
    key: K,
    value: ReaderPreferences[K],
  ) {
    setDraft(current => ({ ...current, [key]: value }));
  }
  function choices<
    K extends 'font' | 'align' | 'orientation' | 'palette' | 'status',
  >(label: string, key: K, options: readonly ReaderPreferences[K][]) {
    return (
      <View style={styles.group}>
        <Text style={[styles.title, color]}>{label}</Text>
        <View style={styles.row}>
          {options.map(v => {
            const selected = draft[key] === v;
            const name =
              v === 'sans-serif'
                ? 'Sans serif'
                : v.charAt(0).toUpperCase() + v.slice(1);
            return (
              <Pressable
                key={v}
                accessibilityLabel={label + ' ' + name}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                onPress={() => change(key, v)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: selected ? theme.accent : theme.background,
                  },
                ]}
              >
                <Text
                  style={{ color: selected ? theme.background : theme.text }}
                >
                  {name}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    );
  }
  function slider(
    label: string,
    key: 'size' | 'margin' | 'paragraph' | 'spacing' | 'brightness',
    min: number,
    max: number,
    step: number,
  ) {
    const value = draft[key];
    const fraction = Math.max(0, (value - min) / (max - min));
    const set = (n: number) =>
      change(key, Number(Math.min(max, Math.max(min, n)).toFixed(2)));
    return (
      <View style={styles.group}>
        <Text style={[styles.title, color]}>
          {label} ·{' '}
          {key === 'brightness'
            ? value < 0
              ? 'System'
              : Math.round(value * 100) + '%'
            : value}
        </Text>
        <Slider
          label={label}
          theme={theme}
          fraction={fraction}
          value={value}
          min={min}
          max={max}
          adjust={direction => set(value + step * direction)}
          select={f => set(min + Math.round((f * (max - min)) / step) * step)}
        />
      </View>
    );
  }
  async function importFont() {
    if (!device) {
      setError('Rebuild the Android app to import fonts.');
      return;
    }
    const picker: typeof import('@react-native-documents/picker') = require('@react-native-documents/picker');
    try {
      const [file] = await picker.pick({
        mode: 'open',
        type: ['*/*'],
        allowMultiSelection: false,
      });
      if (!/\.(ttf|otf)$/i.test(file.name ?? '')) throw new Error('font');
      setPendingFont(file.uri);
      change('font', 'custom');
      setError('');
    } catch (e) {
      if (
        picker.isErrorWithCode(e) &&
        e.code === picker.errorCodes.OPERATION_CANCELED
      )
        return;
      setError('Choose a readable TTF or OTF file up to 16 MB.');
    }
  }
  async function confirm() {
    if (!valid || saving) return;
    if (draft.font === 'custom' && pendingFont && device) {
      setSaving(true);
      try {
        setFont(await device.font(pendingFont));
      } catch {
        setSaving(false);
        setError('Choose a readable TTF or OTF file up to 16 MB.');
        return;
      }
    }
    apply(draft);
    close();
  }
  return (
    <LibrarySheet
      title="Reading settings"
      theme={theme}
      close={() => {
        if (!saving) close();
      }}
    >
      {!pdf && (
        <>
          {choices('Typeface', 'font', [
            'sans-serif',
            'serif',
            'monospace',
            ...(settings.font === 'custom' || pendingFont ? ['custom'] : []),
          ])}
          <MenuRow theme={theme} label="Import font" onPress={importFont} />
          {error !== '' && (
            <Text style={color} accessibilityRole="alert">
              {error}
            </Text>
          )}
          {slider('Font size', 'size', 12, 40, 1)}
          {slider('Line spacing', 'spacing', 1.2, 2.2, 0.05)}
          {slider('Paragraph spacing', 'paragraph', 0, 36, 2)}
          {slider('Side margins', 'margin', 0, 56, 2)}
          {choices('Alignment', 'align', ['left', 'justify', 'center'])}
          {choices('Page colors', 'palette', [
            'App',
            'Light',
            'Dark',
            'Sepia',
            'Custom',
          ])}
          {draft.palette === 'Custom' && (
            <>
              {(['paper', 'ink'] as const).map(key => (
                <TextInput
                  key={key}
                  accessibilityLabel={
                    key === 'paper' ? 'Background color' : 'Text color'
                  }
                  maxLength={7}
                  autoCapitalize="characters"
                  value={draft[key]}
                  onChangeText={v => change(key, v)}
                  style={[
                    styles.input,
                    color,
                    { backgroundColor: theme.background },
                  ]}
                />
              ))}
              {!valid && (
                <Text style={color}>
                  Enter two contrasting colors using #RRGGBB.
                </Text>
              )}
            </>
          )}
        </>
      )}
      {choices('Reading status bar', 'status', [
        'Hidden',
        'Progress',
        'Details',
      ])}
      {draft.status === 'Details' &&
        (['clock', 'battery', 'remaining'] as const).map(key => (
          <MenuRow
            key={key}
            theme={theme}
            label={
              {
                clock: 'Time',
                battery: 'Battery',
                remaining: 'Remaining pages and time',
              }[key]
            }
            selected={draft[key]}
            onPress={() => change(key, !draft[key])}
          />
        ))}
      {device && (
        <>
          {slider('Brightness', 'brightness', 0.05, 1, 0.05)}
          <MenuRow
            label="Use system brightness"
            theme={theme}
            onPress={() => change('brightness', -1)}
          />
          {choices('Orientation', 'orientation', [
            'auto',
            'portrait',
            'landscape',
          ])}
          <MenuRow
            label="Keep screen awake"
            theme={theme}
            selected={draft.awake}
            onPress={() => change('awake', !draft.awake)}
          />
        </>
      )}
      <MenuRow
        theme={theme}
        label="Reset reading settings"
        onPress={() => setDraft(defaults)}
      />
      <MenuRow
        theme={theme}
        label="Apply"
        accent
        disabled={!valid || saving}
        onPress={confirm}
      />
    </LibrarySheet>
  );
}

function Slider({
  label,
  theme,
  fraction,
  value,
  min,
  max,
  adjust,
  select,
}: {
  label: string;
  theme: Theme;
  fraction: number;
  value: number;
  min: number;
  max: number;
  adjust: (direction: number) => void;
  select: (f: number) => void;
}) {
  const [width, setWidth] = useState(0);
  function pick(x: number) {
    if (width) select(Math.min(1, Math.max(0, x / width)));
  }
  return (
    <View
      accessibilityLabel={label}
      accessible
      accessibilityRole="adjustable"
      accessibilityValue={{ min, max, now: Math.max(min, value) }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={e =>
        adjust(e.nativeEvent.actionName === 'increment' ? 1 : -1)
      }
      onLayout={e => setWidth(e.nativeEvent.layout.width)}
      onStartShouldSetResponder={() => true}
      onResponderGrant={e => pick(e.nativeEvent.locationX)}
      onResponderMove={e => pick(e.nativeEvent.locationX)}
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
            {
              left: fraction * Math.max(0, width - 18),
              backgroundColor: theme.accent,
            },
          ]}
        />
      </View>
    </View>
  );
}
const styles = StyleSheet.create({
  group: { paddingHorizontal: 10, marginTop: 12 },
  row: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  title: { fontWeight: '600', fontSize: 16, marginBottom: 8 },
  chip: {
    borderRadius: 14,
    paddingHorizontal: 12,
    minHeight: 48,
    justifyContent: 'center',
  },
  input: {
    minHeight: 48,
    borderRadius: 12,
    paddingHorizontal: 10,
    marginTop: 8,
  },
  track: { minHeight: 48, justifyContent: 'center' },
  rail: { height: 5, borderRadius: 3 },
  knob: {
    width: 18,
    height: 18,
    position: 'absolute',
    top: -6.5,
    borderRadius: 9,
  },
});
