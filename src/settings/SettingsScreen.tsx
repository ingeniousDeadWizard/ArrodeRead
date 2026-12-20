import { useEffect, useState } from 'react';
import { BackHandler, StyleSheet, Text, View } from 'react-native';
import { ActionButton } from '../components/ActionButton';
import { ArrodeReadLogo } from '../components/ArrodeReadLogo';
import { Screen } from '../components/Screen';
import { ThemePicker } from '../theme/ThemePicker';
import { defaultTheme, type Theme } from '../theme/themes';

type SettingsScreenProps = {
  currentTheme?: Theme;
  onConfirm: (theme: Theme) => Promise<void>;
  onBack: () => void;
};

export function SettingsScreen({
  currentTheme,
  onConfirm,
  onBack,
}: SettingsScreenProps) {
  const [preview, setPreview] = useState(currentTheme ?? defaultTheme);
  const [saving, setSaving] = useState(false);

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
    return onConfirm(preview);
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
        <Text style={[styles.hint, { color: preview.text }]}>
          {currentTheme
            ? 'Preview a theme before saving.'
            : 'You can change this later in Settings.'}
        </Text>
      </View>
      <View style={styles.actions}>
        <ActionButton
          theme={preview}
          label={
            saving ? 'Saving…' : currentTheme ? 'Save changes' : 'Open Library'
          }
          disabled={saving}
          onPress={confirm}
        />
        <ActionButton
          theme={preview}
          label={currentTheme ? 'Cancel' : 'Back'}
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
    paddingVertical: 36,
  },
  hint: {
    fontSize: 15,
    lineHeight: 22,
    opacity: 0.8,
    marginTop: 28,
    textAlign: 'center',
  },
  actions: { gap: 12 },
});
