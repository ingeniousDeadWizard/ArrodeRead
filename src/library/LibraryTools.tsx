import { QuickPress } from '../components/QuickPress';
import { AppIcon, type IconName } from '../components/AppIcon';
import { createAsyncStorage } from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { Alert, StyleSheet, Text, TextInput, View } from 'react-native';
import type { Theme } from '../theme/themes';
import type { CatalogBook, CustomShelf } from '../documents/NativeBookCatalog';
import { LibrarySheet, MenuRow } from './LibrarySheet';
import {
  inHistory,
  readingSummary,
  readingTime,
  sorts,
  type Sort,
} from './collections';
import { useReadingPeriod } from './useReadingPeriod';

type Display = { sort: Sort; columns: number };
const storage = createAsyncStorage('library_display');

export function useLibraryDisplay() {
  const [display, setDisplay] = useState<Display>({
    sort: 'Title',
    columns: 0,
  });
  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const saved = await storage.getMany(['sort', 'columns']);
        const sort = sorts.find(item => item === saved.sort) ?? 'Title';
        const columns = Number(saved.columns);
        if (active)
          setDisplay({
            sort,
            columns: [1, 2, 3, 4, 5].includes(columns) ? columns : 0,
          });
      } catch {
        /* The default layout works without preference storage. */
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);
  async function save(next: Display) {
    setDisplay(next);
    await storage.setMany({ sort: next.sort, columns: String(next.columns) });
  }
  return { display, save };
}

export function Tool({
  label,
  icon,
  theme,
  onPress,
}: {
  label: string;
  icon: IconName;
  theme: Theme;
  onPress: () => void;
}) {
  return (
    <QuickPress
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.tool,
        pressed && { backgroundColor: theme.surface },
      ]}
    >
      <AppIcon name={icon} theme={theme} />
    </QuickPress>
  );
}

export function DisplayMenu({
  theme,
  display,
  save,
  close,
}: {
  theme: Theme;
  display: Display;
  save: (next: Display) => void;
  close: () => void;
}) {
  const [draft, setDraft] = useState(display);
  return (
    <LibrarySheet title="Library view" theme={theme} close={close}>
      <Text style={[styles.caption, { color: theme.text }]}>Sort by</Text>
      {sorts.map(item => (
        <MenuRow
          key={item}
          theme={theme}
          label={item}
          selected={draft.sort === item}
          onPress={() => setDraft({ ...draft, sort: item })}
        />
      ))}
      <Text style={[styles.caption, { color: theme.text }]}>
        Covers per row
      </Text>
      <View style={styles.row}>
        {[0, 1, 2, 3, 4, 5].map(n => (
          <QuickPress
            accessibilityRole="button"
            accessibilityLabel={n ? `${n} per row` : 'Automatic columns'}
            accessibilityState={{ selected: draft.columns === n }}
            key={n}
            onPress={() => setDraft({ ...draft, columns: n })}
            style={[
              styles.choice,
              draft.columns === n && { backgroundColor: theme.accent },
            ]}
          >
            <Text
              style={{
                color: draft.columns === n ? theme.background : theme.text,
              }}
            >
              {n || 'Auto'}
            </Text>
          </QuickPress>
        ))}
      </View>
      <MenuRow theme={theme} label="Apply" accent onPress={() => save(draft)} />
    </LibrarySheet>
  );
}

export function ShelfEditor({
  theme,
  shelf,
  shelves,
  save,
  remove,
  close,
}: {
  theme: Theme;
  shelf: CustomShelf;
  shelves: CustomShelf[];
  save: (name: string) => void;
  remove: () => void;
  close: () => void;
}) {
  const [name, setName] = useState(shelf.name);
  const title = name.trim();
  const duplicate = [
    'Library',
    ...shelves.filter(s => s.id !== shelf.id).map(s => s.name),
  ].some(s => s.toLowerCase() === title.toLowerCase());
  return (
    <LibrarySheet
      title={shelf.id ? 'Edit Bookshelf' : 'Create Bookshelf'}
      theme={theme}
      close={close}
    >
      <TextInput
        accessibilityLabel="Bookshelf name"
        placeholder="Bookshelf name"
        placeholderTextColor={theme.text}
        value={name}
        onChangeText={setName}
        maxLength={80}
        style={[
          styles.input,
          { backgroundColor: theme.background, color: theme.text },
        ]}
      />
      {duplicate && (
        <Text style={[styles.caption, { color: theme.text }]}>
          Choose a different name.
        </Text>
      )}
      <MenuRow
        label={shelf.id ? 'Save name' : 'Create'}
        theme={theme}
        disabled={!title || duplicate}
        onPress={() => save(title)}
        accent
      />
      {!!shelf.id && (
        <>
          <MenuRow label="Delete bookshelf" theme={theme} onPress={remove} />
          <Text style={[styles.caption, { color: theme.text }]}>
            Deleting a shelf keeps its books in Library.
          </Text>
        </>
      )}
    </LibrarySheet>
  );
}

export function Statistics({
  open,
  books,
  theme,
  notify,
  refreshKey,
  busy,
}: {
  open: (book: CatalogBook) => void;
  books: CatalogBook[];
  theme: Theme;
  notify: (message: string) => void;
  refreshKey: number;
  busy: boolean;
}) {
  const { period, saving, failed, reset } = useReadingPeriod(refreshKey);
  if (!period)
    return (
      <Text style={[styles.caption, { color: theme.text }]}>
        {failed
          ? 'Couldn’t load statistics. Pull down to retry.'
          : 'Loading statistics…'}
      </Text>
    );

  const data = readingSummary(books, period);
  const disabled = busy || saving || (!data.opened && !data.seconds);
  function confirmClear() {
    if (disabled) return;
    Alert.alert(
      'Clear reading statistics?',
      'Start reading time and history over for your Library. Your books, reading progress, bookmarks, highlights and Continue Reading will stay as they are.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear',
          style: 'destructive',
          onPress: async () => {
            const saved = await reset(books);
            notify(
              saved
                ? 'Reading statistics cleared.'
                : 'Couldn’t clear statistics. Try again.',
            );
          },
        },
      ],
    );
  }
  const time =
    data.seconds < 60
      ? `${data.seconds} sec`
      : `${Math.floor(data.seconds / 3600)} h ${Math.floor(
          (data.seconds % 3600) / 60,
        )} min`;
  return (
    <View style={styles.stats}>
      <View style={styles.summary}>
        <Text style={[styles.duration, styles.time, { color: theme.accent }]}>
          {time}
        </Text>
        <QuickPress
          accessibilityRole="button"
          accessibilityLabel="Clear reading statistics"
          accessibilityState={{ disabled }}
          disabled={disabled}
          onPress={confirmClear}
          style={[
            styles.clear,
            { backgroundColor: theme.surface },
            disabled && styles.dim,
          ]}
        >
          <Text style={[styles.clearLabel, { color: theme.text }]}>
            {saving ? 'Clearing…' : 'Clear'}
          </Text>
        </QuickPress>
      </View>
      <Text style={{ color: theme.text }}>
        Time in the reader for books in your Library
      </Text>
      {Object.entries({
        'In Library': data.total,
        Opened: data.opened,
        'Reading Now': data.reading,
        Finished: data.finished,
        Favorites: data.favorites,
      }).map(([name, value]) => (
        <View
          key={name}
          style={[styles.stat, { backgroundColor: theme.surface }]}
        >
          <Text style={[styles.statLabel, { color: theme.text }]}>{name}</Text>
          <Text style={[styles.count, { color: theme.accent }]}>{value}</Text>
        </View>
      ))}
      <Text style={[styles.duration, { color: theme.text }]}>
        Reading history
      </Text>
      {!data.opened && (
        <Text style={{ color: theme.text }}>No reading history yet.</Text>
      )}
      {books
        .filter(book => inHistory(book, period))
        .sort((a, b) => b.openedAt! - a.openedAt!)
        .map(book => (
          <QuickPress
            key={book.id}
            accessibilityLabel={'Reopen ' + book.title}
            accessibilityRole="button"
            onPress={() => open(book)}
            style={[styles.stat, { backgroundColor: theme.surface }]}
          >
            <View style={styles.details}>
              <Text
                numberOfLines={2}
                style={[styles.statLabel, { color: theme.text }]}
              >
                {book.title}
              </Text>
              <Text style={{ color: theme.text }}>
                {new Date(book.openedAt!).toLocaleDateString()} ·{' '}
                {Math.round(readingTime(book, period) / 60)} min
              </Text>
            </View>
            <Text style={{ color: theme.accent }}>
              {Math.round((book.progress ?? 0) * 100)}%
            </Text>
          </QuickPress>
        ))}
    </View>
  );
}

const styles = StyleSheet.create({
  tool: {
    minWidth: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    paddingHorizontal: 6,
  },
  row: { flexDirection: 'row', flexWrap: 'wrap', paddingBottom: 10 },
  choice: {
    minWidth: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
  },
  caption: { margin: 10, fontSize: 14 },
  input: {
    borderRadius: 12,
    minHeight: 48,
    fontSize: 16,
    paddingHorizontal: 14,
    marginVertical: 12,
  },
  details: { flex: 1, gap: 6 },
  stats: { gap: 12, marginTop: 24 },
  summary: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  time: { flex: 1 },
  clear: {
    minHeight: 48,
    paddingHorizontal: 16,
    borderRadius: 12,
    justifyContent: 'center',
  },
  clearLabel: { fontSize: 16, fontWeight: '600' },
  dim: { opacity: 0.45 },
  duration: { fontSize: 32, fontWeight: 'bold' },
  stat: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 18,
    borderRadius: 12,
  },
  statLabel: { flex: 1, fontSize: 17 },
  count: { fontSize: 20, fontWeight: '600' },
});
