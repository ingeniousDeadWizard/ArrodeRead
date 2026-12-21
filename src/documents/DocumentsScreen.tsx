import { AppIcon } from '../components/AppIcon';
import { useCallback, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  RefreshControl,
  FlatList,
  type ListViewToken,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ActionButton } from '../components/ActionButton';
import type { Theme } from '../theme/themes';
import { SidebarLayout } from '../components/SidebarLayout';
import { QuickPress } from '../components/QuickPress';
import { ReaderScreen } from '../reader/ReaderScreen';
import { BookInfo } from '../library/BookActions';
import { LibrarySheet, MenuRow } from '../library/LibrarySheet';
import { DocumentFiltersSheet } from './DocumentFiltersSheet';
import {
  defaults,
  matchingDocuments,
  type DocumentFilters,
} from './documentFilters';
import type { CatalogBook } from './NativeBookCatalog';
import { DocumentRow } from './DocumentRow';
import { useDocuments } from './useDocuments';
import type { Collection } from '../library/collections';
import type { Format } from './formats';

type Props = {
  theme: Theme;
  onLibrary: () => void;
  onCollection?: (collection: Collection) => void;
  onSettings: () => void;
  discovery?: Format[];
};

export function DocumentsScreen({
  theme,
  onLibrary,
  onCollection,
  onSettings,
  discovery,
}: Props) {
  const {
    books,
    reading,
    open,
    finish,
    closeReader,
    updateReading,
    onViewableItemsChanged,
    supported,
    access,
    busy,
    updating,
    refreshing,
    notice,
    requestAccess,
    chooseFile,
    changeMembership,
    refresh,
  } = useDocuments(discovery);
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState(defaults);
  const [sheet, setSheet] = useState(false);
  const [details, setDetails] = useState<string>();
  const selected = details
    ? books.find(book => book.id === details)
    : undefined;
  const list = useRef<FlatList<CatalogBook>>(null);
  const showDetails = useCallback((book: CatalogBook) => {
    Keyboard.dismiss();
    setDetails(book.id);
  }, []);
  const read = useCallback(
    (book: CatalogBook) => {
      Keyboard.dismiss();
      setDetails(undefined);
      open(book);
    },
    [open],
  );
  function apply(next: DocumentFilters) {
    setSheet(false);
    setFilters(next);
    list.current?.scrollToOffset({ offset: 0, animated: false });
  }
  const filter = filters.format;
  const filtered =
    filters.folder !== undefined ||
    filters.status !== 'All' ||
    filters.membership !== 'All' ||
    filters.sort !== defaults.sort ||
    filter !== 'All';
  const [pastFirstRow, setPastFirstRow] = useState(false);
  const trackVisibleRows = useCallback(
    (info: { viewableItems: ListViewToken[] }) => {
      // Anchoring a result while the filters are visible scrolls the header
      // away when switching to All inserts other books above that result.
      setPastFirstRow((info.viewableItems[0]?.index ?? 0) > 0);
      onViewableItemsChanged(info);
    },
    [onViewableItemsChanged],
  );
  const text = { color: theme.text };
  const surface = { backgroundColor: theme.surface };
  const visible = useMemo(
    () => matchingDocuments(books, query, filters),
    [books, query, filters],
  );
  const folders = useMemo(
    () =>
      sheet
        ? Array.from(new Set(books.map(b => b.folder ?? null))).sort((a, b) =>
            (a ?? '').localeCompare(b ?? ''),
          )
        : [],
    [books, sheet],
  );

  return (
    <View style={styles.root}>
      {/* Keep the virtualized list mounted while reading, including its native scroll offset. */}
      <View
        style={styles.root}
        pointerEvents={reading ? 'none' : 'auto'}
        importantForAccessibility={reading ? 'no-hide-descendants' : 'auto'}
      >
        <SidebarLayout
          inactive={!!reading}
          current="documents"
          notice={notice}
          theme={theme}
          onLibrary={onLibrary}
          onCollection={onCollection}
          onSettings={onSettings}
        >
          {menuButton => (
            <SafeAreaView
              style={[styles.screen, { backgroundColor: theme.background }]}
            >
              <View style={styles.toolbar}>
                {menuButton}
                <Text
                  accessibilityRole="header"
                  style={[styles.heading, text]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                >
                  All Documents
                </Text>
                <View style={styles.indicator}>
                  {updating && !refreshing && (
                    <ActivityIndicator
                      accessibilityLabel="Updating documents"
                      color={theme.accent}
                    />
                  )}
                </View>
                <QuickPress
                  accessibilityRole="button"
                  accessibilityLabel="Sort and filter documents"
                  accessibilityState={{ selected: filtered }}
                  style={({ pressed }) => [
                    styles.options,
                    (filtered || pressed) && surface,
                  ]}
                  onPress={() => {
                    Keyboard.dismiss();
                    setSheet(true);
                  }}
                >
                  <AppIcon name="sort" theme={theme} />
                  {filtered && (
                    <View
                      style={[styles.dot, { backgroundColor: theme.accent }]}
                    />
                  )}
                </QuickPress>
              </View>
              <FlatList
                ref={list}
                refreshControl={
                  <RefreshControl
                    refreshing={refreshing}
                    onRefresh={refresh}
                    enabled={!busy || refreshing}
                    colors={[theme.accent]}
                    progressBackgroundColor={theme.surface}
                  />
                }
                overScrollMode="never"
                bounces={false}
                maintainVisibleContentPosition={
                  pastFirstRow ? { minIndexForVisible: 0 } : undefined
                }
                data={visible}
                onViewableItemsChanged={trackVisibleRows}
                keyExtractor={book => book.id}
                keyboardShouldPersistTaps="handled"
                ListHeaderComponent={
                  <View style={styles.header}>
                    {(access === 'settings' || access === 'legacy') && (
                      <View style={[styles.prompt, surface]}>
                        <Text style={[styles.body, text]}>
                          Find books in shared storage.{' '}
                          {access === 'settings'
                            ? 'Android grants broad read and write access. ArrodeRead reads book details and creates cover previews on this device.'
                            : 'Allow access to read files on this device.'}{' '}
                          You can also choose files individually.
                        </Text>
                        <ActionButton
                          label="Enable discovery"
                          theme={theme}
                          disabled={updating}
                          onPress={requestAccess}
                        />
                      </View>
                    )}
                    <View style={styles.row}>
                      <ActionButton
                        label="Choose file"
                        theme={theme}
                        onPress={chooseFile}
                        disabled={updating}
                        secondary
                      />
                      <ActionButton
                        label={access === 'granted' ? 'Rescan' : 'Refresh'}
                        theme={theme}
                        onPress={refresh}
                        disabled={updating}
                        secondary
                      />
                    </View>
                    {books.length > 0 && (
                      <>
                        <View style={[styles.searchBar, surface]}>
                          <AppIcon name="search" theme={theme} size={20} />
                          <TextInput
                            accessibilityLabel="Search documents"
                            placeholder="Search by title or author"
                            placeholderTextColor={theme.text}
                            value={query}
                            onChangeText={setQuery}
                            style={[styles.search, text]}
                          />
                        </View>
                        <View style={styles.row}>
                          {['All', ...supported].map(option => (
                            <Pressable
                              key={option}
                              accessibilityRole="button"
                              accessibilityLabel={option}
                              accessibilityState={{
                                selected: filter === option,
                              }}
                              onPress={() =>
                                setFilters({ ...filters, format: option })
                              }
                              style={[
                                styles.filter,
                                filter === option && surface,
                              ]}
                            >
                              <Text style={[styles.label, text]}>{option}</Text>
                            </Pressable>
                          ))}
                        </View>
                      </>
                    )}
                  </View>
                }
                ListEmptyComponent={
                  !updating ? (
                    <Text style={[styles.body, text]}>
                      {books.length
                        ? 'No matching documents.'
                        : 'No documents yet.'}
                    </Text>
                  ) : undefined
                }
                renderItem={({ item }) => (
                  <DocumentRow
                    book={item}
                    open={read}
                    details={showDetails}
                    theme={theme}
                    busy={busy}
                    onMembershipChange={changeMembership}
                  />
                )}
              />
            </SafeAreaView>
          )}
        </SidebarLayout>
      </View>
      {sheet && (
        <DocumentFiltersSheet
          theme={theme}
          supported={supported}
          folders={folders}
          current={filters}
          apply={apply}
          close={() => setSheet(false)}
        />
      )}
      {selected && (
        <LibrarySheet
          theme={theme}
          title={selected.title}
          close={() => setDetails(undefined)}
        >
          <MenuRow
            theme={theme}
            label="Open document"
            icon="reading"
            accent
            disabled={!selected.available}
            onPress={() => read(selected)}
          />
          <MenuRow
            theme={theme}
            label={
              selected.inLibrary ? 'Remove from Library' : 'Add to Library'
            }
            icon={selected.inLibrary ? 'decrease' : 'create'}
            disabled={busy || (!selected.inLibrary && !selected.available)}
            onPress={() => {
              setDetails(undefined);
              changeMembership(selected, !selected.inLibrary);
            }}
          />
          <BookInfo book={selected} theme={theme} />
        </LibrarySheet>
      )}
      {reading && (
        <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
          <ReaderScreen
            theme={theme}
            book={reading}
            onSaved={updateReading}
            close={closeReader}
            onFinished={finish}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  options: {
    width: 48,
    height: 48,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  dot: {
    position: 'absolute',
    width: 7,
    height: 7,
    borderRadius: 4,
    top: 7,
    right: 7,
  },
  screen: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 12,
    maxWidth: 960,
    width: '100%',
    alignSelf: 'center',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 10,
  },
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  heading: { flex: 1, fontSize: 24, fontWeight: 'bold' },
  indicator: {
    width: 28,
    height: 48,
    overflow: 'hidden',
    justifyContent: 'center',
  },
  header: { paddingVertical: 18, gap: 14 },
  body: { fontSize: 16, lineHeight: 23 },
  prompt: { padding: 16, gap: 14, borderRadius: 16 },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    paddingLeft: 14,
    gap: 8,
  },
  search: { flex: 1, fontSize: 16, minHeight: 48, paddingRight: 14 },
  filter: {
    paddingHorizontal: 14,
    minHeight: 48,
    justifyContent: 'center',
    borderRadius: 12,
  },
  label: { fontWeight: '600', fontSize: 16 },
});
