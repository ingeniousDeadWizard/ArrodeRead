import { StyleSheet, Text, View } from 'react-native';
import { ActionButton } from '../components/ActionButton';
import { ArrodeReadLogo } from '../components/ArrodeReadLogo';
import { Screen } from '../components/Screen';
import type { Theme } from '../theme/themes';

type LibraryScreenProps = {
  theme: Theme;
  onSettings: () => void;
  temporary: boolean;
};

export function LibraryScreen({
  theme,
  onSettings,
  temporary,
}: LibraryScreenProps) {
  return (
    <Screen theme={theme}>
      <View style={styles.toolbar}>
        <Text
          accessibilityRole="header"
          style={[styles.title, { color: theme.text }]}
        >
          Library
        </Text>
        <ActionButton
          theme={theme}
          label="Settings"
          onPress={onSettings}
          secondary
        />
      </View>
      {temporary && (
        <Text
          accessibilityRole="alert"
          style={[
            styles.notice,
            { color: theme.text, backgroundColor: theme.surface },
          ]}
        >
          Couldn’t save your theme. It will apply for this session. Try again in
          Settings.
        </Text>
      )}
      <View style={styles.empty}>
        <ArrodeReadLogo theme={theme} />
        <Text style={[styles.heading, { color: theme.text }]}>
          Your library is empty
        </Text>
        <Text style={[styles.caption, { color: theme.text }]}>
          Books you add will appear here.
        </Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 12,
  },
  title: { fontSize: 30, fontWeight: 'bold' },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 48,
  },
  heading: { fontSize: 21, fontWeight: '600', textAlign: 'center' },
  caption: { fontSize: 16, textAlign: 'center', marginTop: 8, opacity: 0.8 },
  notice: {
    marginTop: 16,
    padding: 16,
    borderRadius: 12,
    fontSize: 15,
    lineHeight: 22,
  },
});
