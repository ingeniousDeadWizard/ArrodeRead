import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { LibrarySheet, MenuRow } from '../library/LibrarySheet';
import type { Theme } from '../theme/themes';
import device from './NativeReaderDevice';
import { ReadingBrightness } from './ReadingBrightness';
import { CustomColors } from './CustomColors';
import { ReadingSlider } from './ReadingSlider';
import {
  defaults,
  readingColors,
  fontNames,
  typefaces,
  paletteNames,
  type ReaderPreferences,
} from './preferences';

type Props = {
  theme: Theme;
  pdf: boolean;
  settings: ReaderPreferences;
  update: (patch: Partial<ReaderPreferences>, preview?: boolean) => void;
  font?: string;
  setFont: (family: string) => void;
  close: () => void;
};

export function ReadingSettings({
  theme,
  pdf,
  settings,
  update: save,
  font,
  setFont,
  close,
}: Props) {
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState('');
  const [expanded, setExpanded] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [preview, setPreview] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  // A drag can pause while the finger is still down. Start the idle
  // countdown only after release, and restart it for each new adjustment.
  function showPreview(held = false) {
    clearTimeout(timer.current);
    setPreview(true);
    if (!held) timer.current = setTimeout(() => setPreview(false), 1500);
  }
  function update(patch: Partial<ReaderPreferences>, held = false) {
    save(patch, held);
    showPreview(held);
  }
  function lock(held: boolean) {
    setDragging(held);
    if (held) showPreview(true);
  }

  const color = { color: theme.text };
  function choices<
    K extends 'font' | 'align' | 'orientation' | 'palette' | 'status',
  >(label: string, key: K, options: readonly ReaderPreferences[K][]) {
    return (
      <View style={styles.group}>
        <Text style={[styles.title, color]}>{label}</Text>
        <View style={styles.row}>
          {options.map(v => {
            const selected = settings[key] === v;
            const sample =
              key === 'palette'
                ? readingColors(theme, {
                    ...settings,
                    palette: v as ReaderPreferences['palette'],
                  })
                : undefined;
            const family =
              key === 'font' ? (v === 'custom' ? font : v) : undefined;
            const name =
              key === 'font'
                ? typefaces[v as ReaderPreferences['font']]
                : v.charAt(0).toUpperCase() + v.slice(1);
            return (
              <Pressable
                key={v}
                accessibilityLabel={label + ' ' + name}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                onPress={() => update({ [key]: v })}
                style={[
                  styles.chip,
                  {
                    backgroundColor:
                      sample?.background ??
                      (selected ? theme.accent : theme.background),
                  },
                  selected && { borderColor: theme.accent },
                ]}
              >
                <Text
                  style={{
                    fontFamily: family,
                    color:
                      sample?.text ??
                      (selected ? theme.background : theme.text),
                  }}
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
    key: 'size' | 'margin' | 'paragraph' | 'spacing',
    min: number,
    max: number,
    step: number,
  ) {
    const value = settings[key];
    const display = String(value);
    return (
      <View style={styles.group}>
        <Text style={[styles.title, color]}>
          {label} · {display}
        </Text>
        <ReadingSlider
          label={label}
          theme={theme}
          value={value}
          display={display}
          min={min}
          max={max}
          step={step}
          change={(next, held) => update({ [key]: next }, held)}
          lock={lock}
        />
      </View>
    );
  }
  async function importFont() {
    if (!device) {
      setError('Rebuild the Android app to import fonts.');
      return;
    }
    setImporting(true);
    const picker: typeof import('@react-native-documents/picker') = require('@react-native-documents/picker');
    try {
      const [file] = await picker.pick({
        mode: 'open',
        type: ['*/*'],
        allowMultiSelection: false,
      });
      if (!/\.(ttf|otf)$/i.test(file.name ?? '')) throw new Error('font');
      setFont(await device.font(file.uri));
      update({ font: 'custom' });
      setError('');
    } catch (e) {
      if (
        picker.isErrorWithCode(e) &&
        e.code === picker.errorCodes.OPERATION_CANCELED
      )
        return;
      setError('Choose a readable TTF or OTF file up to 16 MB.');
    } finally {
      setImporting(false);
    }
  }
  const brightnessControl = device && (
    <View style={styles.group}>
      <ReadingBrightness
        theme={theme}
        value={settings.brightness}
        lock={lock}
        change={(brightness, held) => update({ brightness }, held)}
      />
    </View>
  );
  return (
    <LibrarySheet
      title="Reading settings"
      theme={theme}
      locked={dragging}
      preview={preview}
      onInteraction={preview && !dragging ? () => showPreview() : undefined}
      cancelLabel="Close"
      close={() => {
        if (!importing) close();
      }}
    >
      {!pdf && (
        <>
          {slider('Font size', 'size', 12, 40, 1)}
          {slider('Line spacing', 'spacing', 1.2, 2.2, 0.05)}
          {choices('Page colors', 'palette', paletteNames)}
          {settings.palette === 'Custom' && (
            <View style={styles.group}>
              <CustomColors
                theme={theme}
                settings={settings}
                update={update}
                lock={lock}
                font={font}
              />
            </View>
          )}
        </>
      )}
      {pdf && brightnessControl}
      <MenuRow
        theme={theme}
        label={expanded ? 'Fewer settings' : 'More settings'}
        accent
        onPress={() => setExpanded(v => !v)}
      />
      {expanded && (
        <>
          {!pdf && (
            <>
              {choices(
                'Typeface',
                'font',
                fontNames.filter(f => f !== 'custom' || !!font),
              )}
              <MenuRow
                theme={theme}
                label="Import font"
                disabled={importing}
                onPress={importFont}
              />
              {error !== '' && (
                <Text style={color} accessibilityRole="alert">
                  {error}
                </Text>
              )}
              {slider('Paragraph spacing', 'paragraph', 0, 36, 2)}
              {slider('Side margins', 'margin', 0, 56, 2)}
              {choices('Alignment', 'align', ['left', 'justify', 'center'])}
            </>
          )}
          {!pdf && brightnessControl}
          {choices('Progress in controls', 'status', [
            'Hidden',
            'Progress',
            'Details',
          ])}
          {settings.status === 'Details' &&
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
                selected={settings[key]}
                onPress={() => update({ [key]: !settings[key] })}
              />
            ))}
          {device &&
            choices('Orientation', 'orientation', [
              'auto',
              'portrait',
              'landscape',
            ])}
          {device && (
            <MenuRow
              theme={theme}
              label="Keep screen awake"
              selected={settings.awake}
              onPress={() => update({ awake: !settings.awake })}
            />
          )}
          <MenuRow
            theme={theme}
            label="Reset reading settings"
            onPress={() => {
              setError('');
              update(defaults);
            }}
          />
        </>
      )}
    </LibrarySheet>
  );
}

const styles = StyleSheet.create({
  group: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 14 },
  row: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  title: { fontWeight: '600', fontSize: 16, marginBottom: 8 },
  chip: {
    borderRadius: 14,
    borderWidth: 2,
    borderColor: 'transparent',
    paddingHorizontal: 10,
    minHeight: 48,
    justifyContent: 'center',
  },
});
