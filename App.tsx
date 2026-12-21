import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Screen } from './src/components/Screen';
import { DocumentsScreen } from './src/documents/DocumentsScreen';
import catalog from './src/documents/NativeBookCatalog';
import type { Collection } from './src/library/collections';
import { LibraryScreen } from './src/library/LibraryScreen';
import {
  sampleRecentBooks,
  sampleShelves,
  selectSampleBook,
} from './src/library/sampleLibrary';
import { WelcomeScreen } from './src/onboarding/WelcomeScreen';
import { SettingsScreen } from './src/settings/SettingsScreen';
import launcherIcon from './src/settings/NativeLauncherIcon';
import {
  loadPreferences,
  savePreferences,
  type Preferences,
} from './src/settings/preferences';
import { defaultTheme } from './src/theme/themes';

type Destination = 'loading' | 'welcome' | 'settings' | 'library' | 'documents';

function syncLauncherIcon(
  { theme, matchAppIcon = true }: Preferences,
  notifyOnError: boolean,
) {
  launcherIcon?.setIcon(matchAppIcon ? theme.id : defaultTheme.id).catch(() => {
    if (notifyOnError) {
      Alert.alert(
        'Couldn’t update the app icon',
        'Your settings were saved. ArrodeRead will try again next time it opens.',
      );
    }
  });
}

function ArrodeRead() {
  const [screen, setScreen] = useState<Destination>('loading');
  const [settingsOrigin, setSettingsOrigin] = useState<'library' | 'documents'>(
    'library',
  );
  const [collection, setCollection] = useState<Collection>('library');
  function openCollection(next: Collection) {
    setCollection(next);
    setScreen('library');
  }
  const [preferences, setPreferences] = useState<Preferences>();
  const [recent, setRecent] = useState(sampleRecentBooks);
  const [temporary, setTemporary] = useState(false);

  useEffect(() => {
    let active = true;

    async function restore() {
      try {
        const saved = await loadPreferences();
        if (active) {
          setPreferences(saved);
          if (saved) {
            syncLauncherIcon(saved, false);
          }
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

  function openSettings(origin: 'library' | 'documents') {
    setSettingsOrigin(origin);
    setScreen('settings');
  }

  async function confirmSettings(choice: Preferences) {
    try {
      await savePreferences(choice);
      setTemporary(false);
      syncLauncherIcon(choice, true);
    } catch {
      setTemporary(true);
    }
    setPreferences(choice);
    setScreen(settingsOrigin);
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
          current={preferences}
          onConfirm={confirmSettings}
          onBack={() => setScreen(preferences ? settingsOrigin : 'welcome')}
        />
      )}
      {screen === 'documents' && preferences && (
        <DocumentsScreen
          theme={preferences.theme}
          discovery={preferences.discovery}
          onLibrary={() => openCollection('library')}
          onCollection={openCollection}
          onSettings={() => openSettings('documents')}
        />
      )}
      {screen === 'library' && preferences && (
        <LibraryScreen
          preferences={preferences}
          collection={collection}
          onCollection={openCollection}
          shelves={catalog ? [] : sampleShelves}
          recent={catalog ? [] : recent}
          onDocuments={() => setScreen('documents')}
          onSelect={book => setRecent(books => selectSampleBook(books, book))}
          temporary={temporary}
          onSettings={() => openSettings('library')}
        />
      )}
    </SafeAreaProvider>
  );
}

export default ArrodeRead;
