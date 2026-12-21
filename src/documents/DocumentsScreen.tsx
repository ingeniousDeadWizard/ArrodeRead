import { AppIcon } from '../components/AppIcon';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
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
  const [filter, setFilter] = useState('All');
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
  const search = query.trim().toLowerCase();
  const visible = books.filter(
    book =>
      (filter === 'All' || book.format === filter) &&
      (book.title.toLowerCase().includes(search) ||
        book.fileTitle?.toLowerCase().includes(search) ||
        book.author?.toLowerCase().includes(search)),
  );

  return (
    <SidebarLayout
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
          </View>
          <FlatList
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
                          accessibilityState={{ selected: filter === option }}
                          onPress={() => setFilter(option)}
                          style={[styles.filter, filter === option && surface]}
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
                theme={theme}
                busy={busy}
                onMembershipChange={changeMembership}
              />
            )}
          />
        </SafeAreaView>
      )}
    </SidebarLayout>
  );
}

const styles = StyleSheet.create({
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
    width: 76,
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
