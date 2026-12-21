import { useRef, useState } from 'react';
import {
  Pressable,
  FlatList,
  RefreshControl,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { ActionButton } from '../components/ActionButton';
import { ArrodeReadLogo } from '../components/ArrodeReadLogo';
import { SafeAreaView } from 'react-native-safe-area-context';
import { screenPadding } from '../components/Screen';
import { SidebarLayout } from '../components/SidebarLayout';
import catalog, {
  type CatalogBook,
  type CustomShelf,
} from '../documents/NativeBookCatalog';
import { ReaderScreen } from '../reader/ReaderScreen';
import type { Preferences } from '../settings/preferences';
import { BookActions } from './BookActions';
import { Bookshelf, shelfColumns } from './Bookshelf';
import { collectionNames, matchingBooks, type Collection } from './collections';
import { ContinueReading } from './ContinueReading';
import {
  DisplayMenu,
  ShelfEditor,
  Statistics,
  Tool,
  useLibraryDisplay,
} from './LibraryTools';
import type { Book, Shelf } from './sampleLibrary';
import { SelectedBooks } from './SelectedBooks';
import {
  DesignSheet,
  OrderSheet,
  ShelfSurface,
  useShelfDesigns,
  plain,
} from './ShelfDesign';
import { ordered } from './shelfOrder';
import { Quotes } from './Quotes';
import { useLibrary } from './useLibrary';

type LibraryScreenProps = {
  preferences: Preferences;
  shelves: Shelf[];
  recent: Book[];
  onSelect: (book: Book) => void;
  onSettings: () => void;
  onDocuments: () => void;
  temporary: boolean;
  collection?: Collection;
  onCollection?: (collection: Collection) => void;
};

const emptyShelf: CustomShelf = { id: 0, name: '', bookIds: [] };

export function LibraryScreen({
  preferences: { theme, layout, discovery },
  shelves,
  recent,
  onSelect,
  onSettings,
  onDocuments,
  temporary,
  collection = 'library',
  onCollection,
}: LibraryScreenProps) {
  const [reading, setReading] = useState<CatalogBook>();
  const library = useLibrary(!!reading, discovery);
  const { chosen, status, notice, busy, refreshing, notify } = library;
  const { display, save } = useLibraryDisplay();
  const scrollRef = useRef<FlatList<CatalogBook[]>>(null);
  const { width, fontScale } = useWindowDimensions();
  const designs = useShelfDesigns(notify);
  const [arranging, setArranging] = useState(false);
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [displayMenu, setDisplayMenu] = useState(false);
  const [shelfId, setShelfId] = useState<number>();
  const [editor, setEditor] = useState<CustomShelf>();
  const [selection, setSelection] = useState(new Set<string>());
  const [actions, setActions] = useState<string[]>([]);
  const text = { color: theme.text };
  const activeShelf = library.shelves.find(item => item.id === shelfId);
  const design = activeShelf
    ? designs.designs[activeShelf.id] ?? {
        ...plain,
        columns: display.columns,
        sort: display.sort,
      }
    : undefined;
  const columns =
    (design?.columns ?? display.columns) || shelfColumns(width, fontScale);
  const arrangedShelves = ordered(library.shelves, designs.order);
  const browseShelves =
    (collection === 'shelves' || collection === 'create') && !activeShelf;
  const showGrid =
    !browseShelves && collection !== 'statistics' && collection !== 'quotes';
  const title =
    activeShelf?.name ??
    (browseShelves ? 'Bookshelves' : collectionNames[collection]);
  const matching = matchingBooks(
    chosen,
    collection,
    activeShelf,
    query,
    design?.sort === 'Manual' ? 'Title' : design?.sort ?? display.sort,
  );
  const visible =
    design?.sort === 'Manual' ? ordered(matching, design.order) : matching;
  const targets = chosen.filter(book => actions.includes(book.id));
  const home = collection === 'library';
  const showRecent = home && !searching && !selection.size;
  const canOrganize = !!catalog?.updateBooks;
  const editing = editor ?? (collection === 'create' ? emptyShelf : undefined);
  const samples = shelves.filter(shelf => shelf.books.length);
  const readingNow = matchingBooks(
    chosen,
    'reading',
    undefined,
    '',
    'Last opened',
  ).filter(book => book.openedAt);

  function top() {
    scrollRef.current?.scrollToOffset({ offset: 0, animated: false });
  }
  function stopSearch() {
    setQuery('');
    setSearching(false);
  }
  function navigate(next: Collection) {
    setSelection(new Set());
    stopSearch();
    setShelfId(undefined);
    top();
    onCollection?.(next);
  }
  function back() {
    if (selection.size) setSelection(new Set());
    else if (searching) stopSearch();
    else if (activeShelf) navigate('shelves');
    else if (!home) navigate('library');
    else return false;
    return true;
  }
  function open(book: CatalogBook) {
    if (!book.available) {
      notify('Access unavailable. Choose the file again in All Documents.');
      return;
    }
    if (!catalog?.readSection) {
      setActions([book.id]);
      return;
    }
    notify('');
    setReading(book);
  }
  function toggle(id: string) {
    setSelection(current => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
  function done() {
    setActions([]);
    setSelection(new Set());
  }
  function closeEditor() {
    setEditor(undefined);
    if (collection === 'create') navigate('shelves');
  }

  if (reading)
    return (
      <ReaderScreen
        theme={theme}
        book={reading}
        onSaved={library.updateReading}
        onFinished={async () => {
          await library.editBooks(
            [{ ...reading, readingStatus: 'reading' }],
            { readingStatus: 'finished' },
            'Moved to Finished.',
          );
        }}
        close={() => setReading(undefined)}
      />
    );

  // Virtualize whole rows. A partially filled last row keeps normal cover widths.
  const rows: CatalogBook[][] = [];
  if (showGrid) {
    for (let start = 0; start < visible.length; start += columns)
      rows.push(visible.slice(start, start + columns));
  }
  const chosenIds = new Set(chosen.map(book => book.id));
  return (
    <SidebarLayout
      current="library"
      collection={collection}
      onCollection={navigate}
      onLibraryBack={back}
      notice={notice}
      theme={theme}
      onDocuments={onDocuments}
      onSettings={onSettings}
    >
      {menuButton => (
        <SafeAreaView
          style={[styles.screen, { backgroundColor: theme.background }]}
        >
          <StatusBar barStyle={theme.dark ? 'light-content' : 'dark-content'} />
          <FlatList
            ref={scrollRef}
            refreshControl={
              catalog ? (
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={library.refresh}
                  enabled={status !== 'loading' && (!busy || refreshing)}
                  colors={[theme.accent]}
                  progressBackgroundColor={theme.surface}
                />
              ) : undefined
            }
            overScrollMode="never"
            bounces={false}
            contentContainerStyle={styles.content}
            data={rows}
            keyExtractor={row => row[0].id}
            initialNumToRender={6}
            windowSize={5}
            maxToRenderPerBatch={6}
            ListHeaderComponent={
              <View style={styles.inset}>
                <View style={styles.toolbar}>
                  {selection.size ? (
                    <Tool
                      label="Clear selection"
                      icon="close"
                      theme={theme}
                      onPress={done}
                    />
                  ) : activeShelf ? (
                    <Tool
                      label="Back to Bookshelves"
                      icon="back"
                      theme={theme}
                      onPress={back}
                    />
                  ) : (
                    menuButton
                  )}
                  <Text
                    accessibilityRole="header"
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    style={[styles.title, text]}
                  >
                    {selection.size ? `${selection.size} selected` : title}
                  </Text>
                  {selection.size ? (
                    <Tool
                      label="Selected book actions"
                      icon="more"
                      theme={theme}
                      onPress={() => setActions([...selection])}
                    />
                  ) : (
                    showGrid &&
                    (activeShelf || chosen.length > 0) && (
                      <>
                        <Tool
                          label={searching ? 'Close search' : 'Search Library'}
                          icon={searching ? 'close' : 'search'}
                          theme={theme}
                          onPress={() =>
                            searching ? stopSearch() : setSearching(true)
                          }
                        />
                        <Tool
                          label={
                            activeShelf ? 'Shelf appearance' : 'Sort and layout'
                          }
                          icon="sort"
                          theme={theme}
                          onPress={() => setDisplayMenu(true)}
                        />
                      </>
                    )
                  )}
                </View>
                {searching && (
                  <TextInput
                    accessibilityLabel="Search Library books"
                    autoFocus
                    value={query}
                    onChangeText={setQuery}
                    placeholder="Search by title or author"
                    placeholderTextColor={theme.text}
                    style={[
                      styles.input,
                      text,
                      { backgroundColor: theme.surface },
                    ]}
                  />
                )}
                {status === 'error' && (
                  <Text accessibilityRole="alert" style={[styles.notice, text]}>
                    Couldn’t load your library. Pull down to retry.
                  </Text>
                )}
                {temporary && (
                  <Text
                    accessibilityRole="alert"
                    style={[
                      styles.notice,
                      text,
                      { backgroundColor: theme.surface },
                    ]}
                  >
                    Couldn’t save settings. Changes apply for this session only.
                  </Text>
                )}
                {collection === 'quotes' && (
                  <Quotes
                    theme={theme}
                    books={chosen}
                    refreshKey={library.revision}
                    open={open}
                    notify={notify}
                  />
                )}
                {collection === 'statistics' && (
                  <Statistics
                    books={chosen}
                    theme={theme}
                    open={open}
                    notify={notify}
                    refreshKey={library.revision}
                    busy={busy || status !== 'ready'}
                  />
                )}
                {browseShelves && (
                  <View style={styles.shelves}>
                    {arrangedShelves.length > 1 && (
                      <ActionButton
                        theme={theme}
                        secondary
                        label="Arrange shelves"
                        onPress={() => setArranging(true)}
                      />
                    )}
                    {arrangedShelves.map(shelf => (
                      <View
                        key={shelf.id}
                        style={[
                          styles.shelf,
                          { backgroundColor: theme.surface },
                        ]}
                      >
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={shelf.name}
                          style={styles.shelfName}
                          onPress={() => {
                            setShelfId(shelf.id);
                            top();
                          }}
                        >
                          <Text style={[styles.shelfTitle, text]}>
                            {shelf.name}
                          </Text>
                          <Text style={[styles.count, text]}>
                            {
                              shelf.bookIds.filter(id => chosenIds.has(id))
                                .length
                            }
                          </Text>
                        </Pressable>
                        <Tool
                          theme={theme}
                          label={`Edit ${shelf.name}`}
                          icon="more"
                          onPress={() => setEditor(shelf)}
                        />
                      </View>
                    ))}
                    <ActionButton
                      label="Create Bookshelf"
                      theme={theme}
                      onPress={() => setEditor(emptyShelf)}
                    />
                  </View>
                )}
                {showRecent &&
                  (catalog ? (
                    <ContinueReading
                      theme={theme}
                      layout={layout}
                      books={readingNow}
                      onSelect={open}
                    />
                  ) : (
                    <ContinueReading
                      theme={theme}
                      layout={layout}
                      books={recent}
                      onSelect={book => {
                        onSelect(book);
                        top();
                      }}
                    />
                  ))}
              </View>
            }
            renderItem={({ item }) => (
              <ShelfSurface design={design}>
                <SelectedBooks
                  theme={theme}
                  columns={columns}
                  books={item}
                  busy={busy}
                  selected={selection}
                  onOpen={open}
                  onSelect={id => (canOrganize ? toggle(id) : setActions([id]))}
                  onOptions={book => setActions([book.id])}
                />
              </ShelfSurface>
            )}
            ListFooterComponent={
              <View style={styles.inset}>
                {home &&
                  samples.map(shelf => (
                    <Bookshelf
                      key={shelf.name}
                      shelf={shelf}
                      theme={theme}
                      columns={columns}
                      onSelect={book => {
                        onSelect(book);
                        top();
                      }}
                    />
                  ))}
                {showGrid &&
                  status === 'ready' &&
                  !visible.length &&
                  !samples.length &&
                  !recent.length && (
                    <View style={styles.empty}>
                      {home && !query && <ArrodeReadLogo theme={theme} />}
                      <Text style={[styles.heading, text]}>
                        {query
                          ? 'No matching books.'
                          : home
                          ? 'Your library is empty'
                          : `No books in ${title} yet.`}
                      </Text>
                      {!query && (
                        <>
                          <Text style={[styles.caption, text]}>
                            {home
                              ? 'Choose books from All Documents to show them here.'
                              : activeShelf
                              ? 'Use the three-dot menu on a Library book to add it here.'
                              : 'Choose a book’s reading status or favorite it from its three-dot menu.'}
                          </Text>
                          <ActionButton
                            label={home ? 'All Documents' : 'Go to Library'}
                            theme={theme}
                            onPress={
                              home ? onDocuments : () => navigate('library')
                            }
                          />
                        </>
                      )}
                    </View>
                  )}
              </View>
            }
          />
          {!!targets.length && (
            <BookActions
              books={targets}
              shelves={library.shelves}
              theme={theme}
              close={() => setActions([])}
              remove={() => {
                done();
                if (targets.length === 1) library.removeBook(targets[0]);
                else
                  library.editBooks(
                    targets,
                    { inLibrary: false },
                    'Books removed from Library. Original files unchanged.',
                  );
              }}
              edit={(patch, message) => {
                done();
                library.editBooks(targets, patch, message);
              }}
              saveShelf={(before, after) => {
                done();
                library.changeShelf(before, after, 'Bookshelf updated.');
              }}
              createShelf={() => {
                done();
                setEditor({
                  ...emptyShelf,
                  bookIds: targets.map(book => book.id),
                });
              }}
            />
          )}
          {editing && (
            <ShelfEditor
              theme={theme}
              shelf={editing}
              shelves={library.shelves}
              close={closeEditor}
              save={name => {
                closeEditor();
                library.changeShelf(
                  editing.id ? editing : undefined,
                  { ...editing, name },
                  editing.id ? 'Bookshelf renamed.' : 'Bookshelf created.',
                  designs.resetNewShelf,
                );
              }}
              remove={() => {
                closeEditor();
                library.changeShelf(
                  editing,
                  undefined,
                  'Bookshelf deleted. Books kept in Library.',
                );
              }}
            />
          )}
          {arranging && (
            <OrderSheet
              title={activeShelf ? 'Arrange books' : 'Arrange shelves'}
              theme={theme}
              items={
                activeShelf
                  ? visible.map(b => ({ id: b.id, name: b.title }))
                  : arrangedShelves
              }
              close={() => setArranging(false)}
              save={order => {
                if (activeShelf && design)
                  designs.update(activeShelf.id, {
                    ...design,
                    sort: 'Manual',
                    order,
                  });
                else designs.reorder(order);
                setArranging(false);
              }}
            />
          )}
          {displayMenu && activeShelf && design && (
            <DesignSheet
              theme={theme}
              design={design}
              close={() => setDisplayMenu(false)}
              apply={next => {
                designs.update(activeShelf.id, next);
                setDisplayMenu(false);
              }}
              arrange={() => {
                stopSearch();
                setArranging(true);
              }}
            />
          )}
          {displayMenu && !activeShelf && (
            <DisplayMenu
              theme={theme}
              display={display}
              close={() => setDisplayMenu(false)}
              save={next => {
                setDisplayMenu(false);
                save(next).catch(() =>
                  notify('View changed for this session only.'),
                );
              }}
            />
          )}
        </SafeAreaView>
      )}
    </SidebarLayout>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    flexGrow: 1,
    width: '100%',
    maxWidth: 960,
    alignSelf: 'center',
    paddingVertical: screenPadding,
  },
  inset: { paddingHorizontal: screenPadding },
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  title: { fontSize: 28, fontWeight: 'bold', flex: 1, marginLeft: 4 },
  input: {
    minHeight: 48,
    paddingHorizontal: 14,
    fontSize: 16,
    borderRadius: 12,
    marginVertical: 8,
  },
  shelves: { marginTop: 14, gap: 10 },
  shelf: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    padding: 6,
  },
  shelfName: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 12,
    paddingHorizontal: 12,
    minHeight: 52,
  },
  shelfTitle: { fontWeight: '600', fontSize: 17, flex: 1 },
  count: { opacity: 0.75 },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 48,
    gap: 14,
  },
  heading: { fontSize: 21, fontWeight: '600' },
  caption: { fontSize: 16, textAlign: 'center', lineHeight: 22 },
  notice: {
    marginTop: 16,
    padding: 16,
    borderRadius: 12,
    fontSize: 15,
    lineHeight: 22,
  },
});
