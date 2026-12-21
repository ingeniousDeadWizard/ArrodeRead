import { useEffect, useState } from 'react';
import { ActivityIndicator } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Screen } from './src/components/Screen';
import { DocumentsScreen } from './src/documents/DocumentsScreen';
import catalog, { type CatalogBook } from './src/documents/NativeBookCatalog';
import { libraryMessages, useBookNotice } from './src/library/useBookNotice';
import { LibraryScreen } from './src/library/LibraryScreen';
import {
  sampleRecentBooks,
  sampleShelves,
  selectSampleBook,
} from './src/library/sampleLibrary';
import { WelcomeScreen } from './src/onboarding/WelcomeScreen';
import { SettingsScreen } from './src/settings/SettingsScreen';
import {
  loadPreferences,
  savePreferences,
  type Preferences,
} from './src/settings/preferences';
import { defaultTheme } from './src/theme/themes';

type Destination = 'loading' | 'welcome' | 'settings' | 'library' | 'documents';

function ArrodeRead() {
  const [screen, setScreen] = useState<Destination>('loading');
  const [settingsOrigin, setSettingsOrigin] = useState<'library' | 'documents'>(
    'library',
  );
  const [preferences, setPreferences] = useState<Preferences>();
  const [recent, setRecent] = useState(sampleRecentBooks);
  const [chosen, setChosen] = useState<CatalogBook[]>([]);
  const [catalogError, setCatalogError] = useState(false);
  const [removing, setRemoving] = useState(false);
  const { message, notify } = useBookNotice();
  const [temporary, setTemporary] = useState(false);

  useEffect(() => {
    let active = true;

    async function restore() {
      try {
        const saved = await loadPreferences();
        if (active) {
          setPreferences(saved);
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

  useEffect(() => {
    if (screen !== 'library' || !catalog) return;
    let active = true;
    catalog
      .documents(false)
      .then(books => {
        if (active) {
          setChosen(books.filter(book => book.inLibrary));
          setCatalogError(false);
        }
      })
      .catch(() => {
        if (active) setCatalogError(true);
      });
    return () => {
      active = false;
    };
  }, [screen]);

  function openSettings(origin: 'library' | 'documents') {
    setSettingsOrigin(origin);
    setScreen('settings');
  }

  async function confirmSettings(choice: Preferences) {
    try {
      await savePreferences(choice);
      setTemporary(false);
    } catch {
      setTemporary(true);
    }
    setPreferences(choice);
    setScreen(settingsOrigin);
  }

  async function removeBook(book: CatalogBook) {
    if (!catalog || removing) return;
    setRemoving(true);
    notify('');
    try {
      await catalog.setInLibrary(book.id, false);
      setChosen(books => books.filter(item => item.id !== book.id));
      notify(libraryMessages.removed);
    } catch {
      notify(libraryMessages.removeFailed);
    } finally {
      setRemoving(false);
    }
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
          onLibrary={() => setScreen('library')}
          onSettings={() => openSettings('documents')}
        />
      )}
      {screen === 'library' && preferences && (
        <LibraryScreen
          preferences={preferences}
          shelves={catalog ? [] : sampleShelves}
          recent={catalog ? [] : recent}
          chosen={chosen}
          onRemove={removeBook}
          removing={removing}
          message={message}
          catalogError={catalogError}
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
