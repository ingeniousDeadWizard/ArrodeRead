import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import catalog, {
  type BookSection,
  type CatalogBook,
  type CustomShelf,
  type BookChange,
} from '../documents/NativeBookCatalog';
import type { Theme } from '../theme/themes';
import { readingStates, setShelfBooks } from './collections';
import { LibrarySheet, MenuRow } from './LibrarySheet';

const statuses = Object.keys(readingStates) as (keyof typeof readingStates)[];

type Props = {
  books: CatalogBook[];
  theme: Theme;
  shelves: CustomShelf[];
  close: () => void;
  remove: () => void;
  edit: (patch: Partial<BookChange>, message: string) => void;
  saveShelf: (previous: CustomShelf, next: CustomShelf) => void;
  createShelf: () => void;
};

export function BookActions({
  books,
  theme,
  shelves,
  close,
  remove,
  edit,
  saveShelf,
  createShelf,
}: Props) {
  const [panel, setPanel] = useState<'actions' | 'shelves' | 'info'>('actions');
  const book = books[0];
  if (!book) return null;
  const single = books.length === 1;
  const favorites = books.every(item => item.favorite);
  const title = single ? book.title : `${books.length} books selected`;
  const text = { color: theme.text };
  const extended = !!catalog?.updateBooks;
  return (
    <LibrarySheet
      title={panel === 'shelves' ? 'Bookshelves' : title}
      theme={theme}
      close={panel === 'actions' ? close : () => setPanel('actions')}
      cancelLabel={panel === 'actions' ? 'Cancel' : 'Back'}
    >
      {panel === 'info' && <BookInfo book={book} theme={theme} />}
      {panel === 'shelves' && (
        <>
          {shelves.map(shelf => {
            const all = books.every(item => shelf.bookIds.includes(item.id));
            return (
              <MenuRow
                key={shelf.id}
                icon={all ? 'decrease' : 'create'}
                theme={theme}
                label={`${all ? 'Remove from' : 'Add to'} ${shelf.name}`}
                onPress={() =>
                  saveShelf(shelf, setShelfBooks(shelf, books, !all))
                }
              />
            );
          })}
          <MenuRow
            theme={theme}
            icon="create"
            label="Create Bookshelf"
            accent
            onPress={createShelf}
          />
        </>
      )}
      {panel === 'actions' && (
        <>
          {single && book.author && (
            <Text style={[styles.subtitle, text]}>{book.author}</Text>
          )}
          {single && !book.available && (
            <Text style={[styles.subtitle, text]}>Access unavailable</Text>
          )}
          {extended && (
            <>
              <MenuRow
                theme={theme}
                icon="favorites"
                label={favorites ? 'Remove from Favorites' : 'Add to Favorites'}
                accent
                onPress={() =>
                  edit(
                    { favorite: !favorites },
                    favorites
                      ? 'Removed from Favorites.'
                      : 'Added to Favorites.',
                  )
                }
              />
              <View
                style={[styles.divider, { borderColor: theme.background }]}
              />
              {statuses.map(status => {
                const label = readingStates[status];
                const active = books.every(
                  item => (item.readingStatus ?? 'none') === status,
                );
                if (status === 'none' && active) return null;
                return (
                  <MenuRow
                    key={status}
                    icon={status === 'none' ? 'close' : status}
                    theme={theme}
                    label={label}
                    selected={active}
                    onPress={() => {
                      if (active) close();
                      else
                        edit(
                          { readingStatus: status },
                          status === 'none'
                            ? 'Reading status cleared.'
                            : `Marked as ${label}.`,
                        );
                    }}
                  />
                );
              })}
              <View
                style={[styles.divider, { borderColor: theme.background }]}
              />
              <MenuRow
                theme={theme}
                icon="shelves"
                label="Add to Bookshelf"
                onPress={() => setPanel('shelves')}
              />
              {single && (
                <MenuRow
                  theme={theme}
                  icon="info"
                  label="Book Information"
                  onPress={() => setPanel('info')}
                />
              )}
            </>
          )}
          <MenuRow
            theme={theme}
            icon="decrease"
            label="Remove from Library"
            accessibilityLabel={
              single
                ? `Remove ${book.title} from Library`
                : 'Remove selected from Library'
            }
            hint="Keeps the original files on your device"
            onPress={remove}
          />
        </>
      )}
    </LibrarySheet>
  );
}

export function BookInfo({ book, theme }: { book: CatalogBook; theme: Theme }) {
  const [details, setDetails] = useState<BookSection | null>();
  useEffect(() => {
    let current = true;
    if (book.available && catalog?.readSection) {
      catalog.readSection(book.id, -1).then(
        data => {
          if (current) setDetails(data);
        },
        () => {
          if (current) setDetails(null);
        },
      );
    } else setDetails(null);
    return () => {
      current = false;
    };
  }, [book.id, book.available]);
  const text = [styles.info, { color: theme.text }];
  return (
    <View style={styles.infoBlock}>
      {book.author && <Text style={text}>{book.author}</Text>}
      <Text style={text}>{book.format}</Text>
      {book.folder && <Text style={text}>{book.folder}</Text>}
      {book.fileTitle && book.fileTitle !== book.title && (
        <Text style={text}>{book.fileTitle}</Text>
      )}
      {details === undefined && (
        <Text style={text}>Loading book information…</Text>
      )}
      {details === null && (
        <Text style={text}>Additional details unavailable.</Text>
      )}
      {details && (
        <>
          {details.size != null && details.size >= 0 && (
            <Text style={text}>
              {details.size < 1048576
                ? `${Math.ceil(details.size / 1024)} KB`
                : `${(details.size / 1048576).toFixed(1)} MB`}
            </Text>
          )}
          <Text style={text}>
            {book.format === 'PDF' ? 'Pages' : 'Sections'} · {details.count}
          </Text>
          {!!details.description && (
            <Text selectable style={text}>
              {details.description}
            </Text>
          )}
        </>
      )}
    </View>
  );
}
const styles = StyleSheet.create({
  subtitle: { paddingHorizontal: 10, fontSize: 15, marginBottom: 6 },
  divider: { borderTopWidth: 1, marginVertical: 4 },
  info: { fontSize: 16, lineHeight: 23 },
  infoBlock: { padding: 10, gap: 10 },
});
