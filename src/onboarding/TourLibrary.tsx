import { useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { AppIcon } from '../components/AppIcon';
import { QuickPress } from '../components/QuickPress';
import type { CatalogBook } from '../documents/NativeBookCatalog';
import { shelfColumns } from '../library/Bookshelf';
import { matchingBooks, type Sort } from '../library/collections';
import { LibrarySheet, MenuRow } from '../library/LibrarySheet';
import { DisplayMenu } from '../library/LibraryTools';
import { SelectedBooks } from '../library/SelectedBooks';
import type { Theme } from '../theme/themes';

export type TourBook = CatalogBook & { inClassics?: boolean };

type Props = {
  books: TourBook[];
  theme: Theme;
  openBook: (book: TourBook) => void;
  update: (book: TourBook) => void;
};

export function TourLibrary({ books, theme, openBook, update }: Props) {
  const [options, setOptions] = useState<TourBook>();
  const [shelves, setShelves] = useState(false);
  const [notice, setNotice] = useState('');
  const [showLayout, setShowLayout] = useState(false);
  const [display, setDisplay] = useState({ sort: 'Title' as Sort, columns: 0 });
  const { width, fontScale } = useWindowDimensions();
  const columns = display.columns || shelfColumns(width, fontScale);
  const sorted = matchingBooks(books, 'library', undefined, '', display.sort);
  function closeMenu() {
    if (shelves) setShelves(false);
    else setOptions(undefined);
  }
  function save(book: TourBook, collection: string, added: boolean) {
    update(book);
    setNotice(
      book.title + (added ? ' added to ' : ' removed from ') + collection + '.',
    );
    setOptions(undefined);
    setShelves(false);
  }

  return (
    <>
      <Text
        accessibilityLiveRegion="polite"
        style={[styles.hint, { color: theme.text }]}
      >
        {notice ||
          'Tap the three dots on a cover to add a favorite or choose a bookshelf.'}
      </Text>
      <QuickPress
        accessibilityRole="button"
        accessibilityLabel="Sort and layout"
        accessibilityHint="Try a different number of covers per row in the sample grid"
        onPress={() => setShowLayout(true)}
        style={[styles.layout, { backgroundColor: theme.surface }]}
      >
        <AppIcon name="sort" size={21} theme={theme} />
        <Text style={[styles.label, { color: theme.text }]}>
          Sort and layout
        </Text>
        <Text style={{ color: theme.accent }}>{columns} per row</Text>
      </QuickPress>
      <Text style={[styles.open, { color: theme.accent }]}>
        Tap a cover to read a sample.
      </Text>
      <View style={styles.grid}>
        {Array.from(
          { length: Math.ceil(sorted.length / columns) },
          (_, row) => (
            <SelectedBooks
              key={row}
              books={sorted.slice(row * columns, (row + 1) * columns)}
              theme={theme}
              columns={columns}
              selected={new Set()}
              busy={false}
              onOpen={openBook}
              onOptions={setOptions}
            />
          ),
        )}
      </View>
      {showLayout && (
        <DisplayMenu
          theme={theme}
          display={display}
          close={() => setShowLayout(false)}
          save={next => {
            setDisplay(next);
            setShowLayout(false);
          }}
        />
      )}
      {options && (
        <LibrarySheet
          title={shelves ? 'Bookshelves' : options.title}
          theme={theme}
          close={closeMenu}
          cancelLabel={shelves ? 'Back' : 'Cancel'}
        >
          {shelves ? (
            <MenuRow
              theme={theme}
              icon={options.inClassics ? 'decrease' : 'create'}
              label={
                options.inClassics ? 'Remove from Classics' : 'Add to Classics'
              }
              onPress={() =>
                save(
                  { ...options, inClassics: !options.inClassics },
                  'Classics',
                  !options.inClassics,
                )
              }
            />
          ) : (
            <>
              <MenuRow
                theme={theme}
                icon="favorites"
                accent
                label={
                  options.favorite
                    ? 'Remove from Favorites'
                    : 'Add to Favorites'
                }
                onPress={() =>
                  save(
                    { ...options, favorite: !options.favorite },
                    'Favorites',
                    !options.favorite,
                  )
                }
              />
              <MenuRow
                theme={theme}
                icon="shelves"
                label="Add to Bookshelf"
                onPress={() => setShelves(true)}
              />
            </>
          )}
        </LibrarySheet>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  grid: { width: '100%', maxWidth: 340, alignSelf: 'center' },
  hint: { fontSize: 17, lineHeight: 25, textAlign: 'center', marginBottom: 12 },
  layout: {
    minHeight: 48,
    width: '100%',
    maxWidth: 340,
    alignSelf: 'center',
    alignItems: 'center',
    flexDirection: 'row',
    gap: 10,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  label: { fontSize: 16, fontWeight: '600', flex: 1 },
  open: {
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
    marginVertical: 14,
  },
});
