import { useRef } from 'react';
import {
  type ScrollViewInstance,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { ActionButton } from '../components/ActionButton';
import { ArrodeReadLogo } from '../components/ArrodeReadLogo';
import { Screen } from '../components/Screen';
import type { CatalogBook } from '../documents/NativeBookCatalog';
import { SidebarLayout } from '../components/SidebarLayout';
import { SelectedBooks } from './SelectedBooks';
import type { Preferences } from '../settings/preferences';
import { Bookshelf, shelfColumns } from './Bookshelf';
import { ContinueReading } from './ContinueReading';
import type { Book, Shelf } from './sampleLibrary';

type LibraryScreenProps = {
  preferences: Preferences;
  shelves: Shelf[];
  recent: Book[];
  onSelect: (book: Book) => void;
  onSettings: () => void;
  onDocuments: () => void;
  chosen?: CatalogBook[];
  onRemove?: (book: CatalogBook) => void;
  removing?: boolean;
  message?: string;
  catalogError?: boolean;
  temporary: boolean;
};

export function LibraryScreen({
  preferences: { theme, layout },
  shelves,
  recent,
  onSelect,
  onSettings,
  onDocuments,
  chosen = [],
  onRemove,
  removing,
  message,
  catalogError,
  temporary,
}: LibraryScreenProps) {
  const scrollRef = useRef<ScrollViewInstance>(null);
  const { width, fontScale } = useWindowDimensions();
  const columns = shelfColumns(width, fontScale);
  const visibleShelves = shelves.filter(shelf => shelf.books.length > 0);

  function selectBook(book: Book) {
    onSelect(book);
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  }

  return (
    <SidebarLayout
      current="library"
      message={message}
      theme={theme}
      onDocuments={onDocuments}
      onSettings={onSettings}
    >
      {menuButton => (
        <Screen theme={theme} wide scrollRef={scrollRef}>
          <View style={styles.toolbar}>
            {menuButton}
            <Text
              accessibilityRole="header"
              style={[styles.title, { color: theme.text }]}
            >
              Library
            </Text>
          </View>
          {catalogError && (
            <Text
              accessibilityRole="alert"
              style={[styles.notice, { color: theme.text }]}
            >
              Couldn’t load your library. Open All Documents to retry.
            </Text>
          )}
          {temporary && (
            <Text
              accessibilityRole="alert"
              style={[
                styles.notice,
                { color: theme.text, backgroundColor: theme.surface },
              ]}
            >
              Couldn’t save settings. Changes apply for this session only.
            </Text>
          )}
          <ContinueReading
            theme={theme}
            layout={layout}
            books={recent}
            onSelect={selectBook}
          />
          {chosen.length > 0 && onRemove && (
            <SelectedBooks
              theme={theme}
              columns={columns}
              books={chosen}
              onRemove={onRemove}
              removing={removing}
            />
          )}
          {visibleShelves.map(shelf => (
            <Bookshelf
              key={shelf.name}
              shelf={shelf}
              theme={theme}
              columns={columns}
              onSelect={selectBook}
            />
          ))}
          {!catalogError &&
            chosen.length === 0 &&
            visibleShelves.length === 0 &&
            recent.length === 0 && (
              <View style={styles.empty}>
                <ArrodeReadLogo theme={theme} />
                <Text style={[styles.heading, { color: theme.text }]}>
                  Your library is empty
                </Text>
                <Text style={[styles.caption, { color: theme.text }]}>
                  Choose books from All Documents to show them here.
                </Text>
                <View style={styles.browse}>
                  <ActionButton
                    label="All Documents"
                    theme={theme}
                    onPress={onDocuments}
                  />
                </View>
              </View>
            )}
        </Screen>
      )}
    </SidebarLayout>
  );
}

const styles = StyleSheet.create({
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 12,
  },
  title: { fontSize: 30, fontWeight: 'bold', flexGrow: 1 },
  browse: { marginTop: 20 },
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
