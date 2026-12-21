import { useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  FlatList,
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
import { useDocuments } from './useDocuments';
import type { Format } from './formats';

type Props = {
  theme: Theme;
  onLibrary: () => void;
  onSettings: () => void;
  discovery?: Format[];
};

export function DocumentsScreen({
  theme,
  onLibrary,
  onSettings,
  discovery,
}: Props) {
  const {
    books,
    supported,
    access,
    busy,
    updating,
    refreshing,
    message,
    requestAccess,
    chooseFile,
    toggleLibrary,
    refresh,
  } = useDocuments(discovery);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('All');
  const text = { color: theme.text };
  const surface = { backgroundColor: theme.surface };
  const search = query.trim().toLowerCase();
  const visible = books.filter(
    book =>
      (filter === 'All' || book.format === filter) &&
      book.title.toLowerCase().includes(search),
  );

  return (
    <SidebarLayout
      current="documents"
      message={message}
      theme={theme}
      onLibrary={onLibrary}
      onSettings={onSettings}
    >
      {menuButton => (
        <SafeAreaView
          style={[styles.screen, { backgroundColor: theme.background }]}
        >
          <View style={styles.row}>
            {menuButton}
            <Text accessibilityRole="header" style={[styles.heading, text]}>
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
            maintainVisibleContentPosition={{ minIndexForVisible: 1 }}
            data={visible}
            keyExtractor={book => book.id}
            keyboardShouldPersistTaps="handled"
            ListHeaderComponent={
              <View style={styles.header}>
                {(access === 'settings' || access === 'legacy') && (
                  <View style={[styles.prompt, surface]}>
                    <Text style={[styles.body, text]}>
                      Find books in shared storage.{' '}
                      {access === 'settings'
                        ? 'Android grants broad read and write access. ArrodeRead only scans file details on this device.'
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
                    <TextInput
                      accessibilityLabel="Search documents"
                      placeholder="Search by title"
                      placeholderTextColor={theme.text}
                      value={query}
                      onChangeText={setQuery}
                      style={[styles.search, text, surface]}
                    />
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
              <View style={styles.document}>
                <View style={styles.details}>
                  <Text style={[styles.label, text]} numberOfLines={3}>
                    {item.title}
                  </Text>
                  <Text style={text}>
                    {item.format}
                    {!item.available && ' · Access unavailable'}
                  </Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={
                    item.inLibrary
                      ? `Remove ${item.title} from Library`
                      : `Add ${item.title} to Library`
                  }
                  accessibilityState={{ selected: item.inLibrary }}
                  disabled={busy || (!item.available && !item.inLibrary)}
                  onPress={() => toggleLibrary(item)}
                  style={[styles.membership, surface]}
                >
                  {/* Keep the same footprint even when the longer label wraps. */}
                  <Text
                    style={[
                      styles.label,
                      styles.center,
                      text,
                      !item.inLibrary && styles.hidden,
                    ]}
                  >
                    Remove from Library
                  </Text>
                  {!item.inLibrary && (
                    <View style={styles.add}>
                      <Text style={[styles.label, styles.center, text]}>
                        + Library
                      </Text>
                    </View>
                  )}
                </Pressable>
              </View>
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
  heading: { flexShrink: 1, fontSize: 24, fontWeight: 'bold' },
  indicator: { width: 24, height: 24, justifyContent: 'center' },
  membership: {
    width: '38%',
    minWidth: 116,
    minHeight: 56,
    padding: 8,
    justifyContent: 'center',
    borderRadius: 12,
  },
  center: { textAlign: 'center' },
  hidden: { opacity: 0 },
  add: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'center',
    alignItems: 'center',
  },
  header: { paddingVertical: 18, gap: 14 },
  body: { fontSize: 16, lineHeight: 23 },
  prompt: { padding: 16, gap: 14, borderRadius: 16 },
  search: {
    fontSize: 16,
    borderRadius: 12,
    minHeight: 48,
    paddingHorizontal: 14,
  },
  filter: {
    paddingHorizontal: 14,
    minHeight: 48,
    justifyContent: 'center',
    borderRadius: 12,
  },
  document: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
  },
  details: { flex: 1, minWidth: 125, gap: 6 },
  label: { fontWeight: '600', fontSize: 16 },
});
