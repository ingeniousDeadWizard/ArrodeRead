import type { ReactNode } from 'react';
import { ScrollView, StatusBar, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Theme } from '../theme/themes';

export const screenPadding = 20;

type ScreenProps = {
  theme: Theme;
  children: ReactNode;
  scrollEnabled?: boolean;
};

export function Screen({ theme, children, scrollEnabled = true }: ScreenProps) {
  return (
    <SafeAreaView
      style={[styles.screen, { backgroundColor: theme.background }]}
    >
      <StatusBar barStyle={theme.dark ? 'light-content' : 'dark-content'} />
      <ScrollView
        scrollEnabled={scrollEnabled}
        contentContainerStyle={styles.content}
      >
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    flexGrow: 1,
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    justifyContent: 'center',
    padding: screenPadding,
  },
});
