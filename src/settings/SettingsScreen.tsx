import { AppIcon } from '../components/AppIcon';
import { useEffect, useState } from 'react';
import {
  BackHandler,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { ActionButton } from '../components/ActionButton';
import { ArrodeReadLogo } from '../components/ArrodeReadLogo';
import { Screen } from '../components/Screen';
import { ThemePicker } from '../theme/ThemePicker';
import { defaultTheme } from '../theme/themes';
import catalog from '../documents/NativeBookCatalog';
import { defaultDiscovery, formats } from '../documents/formats';
import type { Preferences, ReadingLayout } from './preferences';
import launcherIcon from './NativeLauncherIcon';

type SettingsScreenProps = {
  current?: Preferences;
  onConfirm: (preferences: Preferences) => Promise<void>;
  onBack: () => void;
};

export function SettingsScreen({
  current,
  onConfirm,
  onBack,
}: SettingsScreenProps) {
  const [preview, setPreview] = useState(current?.theme ?? defaultTheme);
  const [layout, setLayout] = useState<ReadingLayout>(
    current?.layout ?? 'focus',
  );
  const [saving, setSaving] = useState(false);
  const [matchAppIcon, setMatchAppIcon] = useState(
    current?.matchAppIcon ?? true,
  );
  const [discovery, setDiscovery] = useState(
    current?.discovery ?? defaultDiscovery,
  );
  const showDiscovery = current && typeof catalog?.scanFormats === 'function';

  useEffect(() => {
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        if (!saving) {
          onBack();
        }
        return true;
      },
    );
    return () => subscription.remove();
  }, [onBack, saving]);

  function confirm() {
    setSaving(true);
    return onConfirm({
      theme: preview,
      layout,
      matchAppIcon,
      discovery: showDiscovery ? discovery : current?.discovery,
    });
  }

  return (
    <Screen theme={preview}>
      <Text
        accessibilityRole="header"
        style={[styles.title, { color: preview.text }]}
      >
        Settings
      </Text>
      <View style={styles.picker}>
        <ArrodeReadLogo theme={preview} />
        <ThemePicker theme={preview} onSelect={setPreview} disabled={saving} />
        {current && (
          <>
            {launcherIcon && (
              <View style={styles.iconSetting}>
                <Text style={[styles.iconLabel, { color: preview.text }]}>
                  Match app icon to theme
                </Text>
                <Switch
                  accessibilityLabel="Match app icon to theme"
                  disabled={saving}
                  value={matchAppIcon}
                  onValueChange={setMatchAppIcon}
                  trackColor={{ true: preview.accent }}
                  thumbColor={matchAppIcon ? preview.background : undefined}
                />
              </View>
            )}
            <View style={styles.caption}>
              <AppIcon name="reading" theme={preview} size={20} />
              <Text style={[styles.captionText, { color: preview.text }]}>
                Continue Reading
              </Text>
            </View>
            <View
              style={styles.choices}
              accessibilityRole="radiogroup"
              accessibilityLabel="Continue Reading"
            >
              {(['focus', 'recent'] as const).map(option => {
                const selected = layout === option;
                const label = option === 'focus' ? 'One book' : 'Three books';
                return (
                  <Pressable
                    key={option}
                    accessibilityRole="radio"
                    accessibilityLabel={label}
                    accessibilityState={{ checked: selected, disabled: saving }}
                    disabled={saving}
                    onPress={() => setLayout(option)}
                    style={[
                      styles.choice,
                      {
                        backgroundColor: selected
                          ? preview.accent
                          : preview.surface,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.label,
                        { color: selected ? preview.background : preview.text },
                      ]}
                    >
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </>
        )}
        {showDiscovery && (
          <>
            <View style={styles.caption}>
              <AppIcon name="documents" theme={preview} size={20} />
              <Text style={[styles.captionText, { color: preview.text }]}>
                Document discovery
              </Text>
            </View>
            <View style={styles.formats}>
              {formats.map(format => {
                const checked = discovery.includes(format);
                return (
                  <Pressable
                    key={format}
                    accessibilityLabel={format}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked }}
                    disabled={saving}
                    onPress={() =>
                      setDiscovery(list =>
                        checked
                          ? list.filter(item => item !== format)
                          : [...list, format],
                      )
                    }
                    style={[
                      styles.format,
                      {
                        backgroundColor: checked
                          ? preview.accent
                          : preview.surface,
                      },
                    ]}
                  >
                    <View style={styles.checkSlot}>
                      {checked && (
                        <AppIcon
                          name="check"
                          theme={preview}
                          size={16}
                          inverted
                        />
                      )}
                    </View>
                    <Text
                      style={[
                        styles.label,
                        { color: checked ? preview.background : preview.text },
                      ]}
                    >
                      {format}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <Text style={[styles.hint, { color: preview.text }]}>
              Applies the next time you open All Documents. Your Library stays
              unchanged.
            </Text>
          </>
        )}
      </View>
      <View style={styles.actions}>
        <ActionButton
          theme={preview}
          label={saving ? 'Saving…' : current ? 'Save changes' : 'Open Library'}
          disabled={saving}
          onPress={confirm}
        />
        <ActionButton
          theme={preview}
          label={current ? 'Cancel' : 'Back'}
          onPress={onBack}
          disabled={saving}
          secondary
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 30, fontWeight: 'bold' },
  picker: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 22,
  },
  caption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 24,
    marginBottom: 12,
  },
  captionText: { fontSize: 16 },
  iconSetting: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    maxWidth: 288,
    minHeight: 48,
    marginTop: 12,
  },
  iconLabel: { flex: 1, fontSize: 16 },
  choices: { flexDirection: 'row', width: '100%', maxWidth: 288, gap: 8 },
  choice: {
    flex: 1,
    justifyContent: 'center',
    minHeight: 48,
    borderRadius: 12,
    padding: 8,
  },
  label: { textAlign: 'center', fontSize: 15, fontWeight: '600' },
  actions: { gap: 12 },
  formats: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
  },
  checkSlot: { width: 16, height: 16 },
  format: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 48,
    justifyContent: 'center',
    borderRadius: 12,
    paddingHorizontal: 12,
  },
  hint: { marginTop: 12, textAlign: 'center', fontSize: 14, lineHeight: 20 },
});
