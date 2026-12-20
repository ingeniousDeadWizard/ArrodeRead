import { useEffect, useState } from 'react';
import { ActivityIndicator } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Screen } from './src/components/Screen';
import { LibraryScreen } from './src/library/LibraryScreen';
import { WelcomeScreen } from './src/onboarding/WelcomeScreen';
import { SettingsScreen } from './src/settings/SettingsScreen';
import { loadTheme, saveTheme } from './src/theme/themeStorage';
import { defaultTheme, type Theme } from './src/theme/themes';

type Destination = 'loading' | 'welcome' | 'settings' | 'library';

function ArrodeRead() {
  const [screen, setScreen] = useState<Destination>('loading');
  const [theme, setTheme] = useState<Theme>();
  const [temporary, setTemporary] = useState(false);

  useEffect(() => {
    let active = true;

    async function restore() {
      try {
        const saved = await loadTheme();
        if (active) {
          setTheme(saved);
          setScreen(saved ? 'library' : 'welcome');
        }
      } catch {
        if (active) {
          setScreen('welcome');
        }
      }
    }

    restore();
    return () => {
      active = false;
    };
  }, []);

  async function confirmTheme(choice: Theme) {
    try {
      await saveTheme(choice);
      setTemporary(false);
    } catch {
      setTemporary(true);
    }
    setTheme(choice);
    setScreen('library');
  }

  return (
    <SafeAreaProvider>
      {screen === 'loading' && (
        <Screen theme={defaultTheme}>
          <ActivityIndicator
            accessibilityLabel="Loading settings"
            color={defaultTheme.accent}
          />
        </Screen>
      )}
      {screen === 'welcome' && (
        <WelcomeScreen onStart={() => setScreen('settings')} />
      )}
      {screen === 'settings' && (
        <SettingsScreen
          currentTheme={theme}
          onConfirm={confirmTheme}
          onBack={() => setScreen(theme ? 'library' : 'welcome')}
        />
      )}
      {screen === 'library' && theme && (
        <LibraryScreen
          theme={theme}
          temporary={temporary}
          onSettings={() => setScreen('settings')}
        />
      )}
    </SafeAreaProvider>
  );
}

export default ArrodeRead;
