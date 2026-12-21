import type { ReactNode, Ref } from 'react';
import {
  ScrollView,
  type ScrollViewInstance,
  StatusBar,
  StyleSheet,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Theme } from '../theme/themes';

type ScreenProps = {
  theme: Theme;
  children: ReactNode;
  wide?: boolean;
  scrollRef?: Ref<ScrollViewInstance>;
};

export function Screen({ theme, children, wide, scrollRef }: ScreenProps) {
  return (
    <SafeAreaView
      style={[styles.screen, { backgroundColor: theme.background }]}
    >
      <StatusBar barStyle={theme.dark ? 'light-content' : 'dark-content'} />
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={[styles.content, wide && styles.wide]}
      >
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  wide: { maxWidth: 960, justifyContent: 'flex-start' },
  content: {
    flexGrow: 1,
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    justifyContent: 'center',
    padding: 20,
  },
});
