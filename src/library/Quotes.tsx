import { useEffect, useState } from 'react';
import { Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { QuickPress } from '../components/QuickPress';
import type { useNotice } from '../components/useNotice';
import type { CatalogBook } from '../documents/NativeBookCatalog';
import {
  decodeMarks,
  markKey,
  readerStorage,
  writeMarks,
  type Mark,
} from '../reader/marks';
import device from '../reader/NativeReaderDevice';
import { MarkEditor } from '../reader/ReaderPanels';
import type { Theme } from '../theme/themes';
import { LibrarySheet, MenuRow } from './LibrarySheet';
import { Tool } from './LibraryTools';

type Entry = { book: CatalogBook; mark: Mark };
type Props = {
  books: CatalogBook[];
  refreshKey: number;
  theme: Theme;
  open: (book: CatalogBook) => void;
  notify: ReturnType<typeof useNotice>['notify'];
};

export function Quotes({ books, refreshKey, theme, open, notify }: Props) {
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(30);
  const [state, setState] = useState('Loading quotes…');
  const [current, setCurrent] = useState<Entry>();
  const [editing, setEditing] = useState(false);
  const [revision, setRevision] = useState(0);
  const ids = JSON.stringify(books.map(b => b.id));
  // Re-read on an explicit refresh even if Library membership is unchanged.
  const [stored, setStored] = useState<Record<string, Mark[]>>({});
  useEffect(() => {
    let active = true;
    async function load() {
      const keys: string[] = JSON.parse(ids);
      const result: Record<string, Mark[]> = {};
      let skipped = false;
      for (let i = 0; i < keys.length && active; i += 100) {
        const part = keys.slice(i, i + 100);
        const values = await readerStorage.getMany(part.map(markKey));
        for (const id of part) {
          try {
            result[id] = decodeMarks(values[markKey(id)]).filter(
              m => m.kind === 'quote',
            );
          } catch {
            skipped = true;
          }
        }
      }
      if (active) {
        setStored(result);
        setState(skipped ? 'Some quotes could not be loaded.' : '');
      }
    }
    load().catch(() => {
      if (active) setState('Couldn’t load quotes.');
    });
    return () => {
      active = false;
    };
  }, [ids, revision, refreshKey]);
  const filter = query.trim().toLowerCase();
  const quotes = books
    .flatMap(book => (stored[book.id] ?? []).map(mark => ({ book, mark })))
    .filter(({ book, mark }) =>
      [book.title, book.author, mark.quote, mark.note].some(v =>
        v?.toLowerCase().includes(filter),
      ),
    )
    .sort((a, b) => Number(b.mark.id) - Number(a.mark.id));
  async function change(
    { book, mark }: Entry,
    replacement: Mark | null,
    undo = false,
  ) {
    try {
      const key = markKey(book.id);
      const all = decodeMarks((await readerStorage.getMany([key]))[key]);
      const rest = all.filter(item => item.id !== mark.id);
      await writeMarks(book.id, replacement ? [replacement, ...rest] : rest);
      setRevision(n => n + 1);
      if (undo) notify('Action cancelled.');
      else if (!replacement)
        notify('Quote removed.', {
          hint: 'Restore quote',
          perform: async () => {
            await change({ book, mark }, mark, true);
          },
        });
      else notify('Quote updated.');
      return true;
    } catch {
      notify('Couldn’t save the quote.');
      return false;
    }
  }
  function close() {
    setCurrent(undefined);
    setEditing(false);
  }
  const ink = { color: theme.text };
  return (
    <View style={styles.list}>
      <TextInput
        accessibilityLabel="Search quotes"
        value={query}
        onChangeText={v => {
          setQuery(v);
          setLimit(30);
        }}
        placeholder="Search quotes, books or authors"
        placeholderTextColor={theme.text}
        style={[styles.input, ink, { backgroundColor: theme.surface }]}
      />
      {!!state && <Text style={ink}>{state}</Text>}
      {!state && !quotes.length && (
        <Text style={ink}>
          {filter
            ? 'No matching quotes.'
            : 'Select a passage in a book and tap Quote to save it here.'}
        </Text>
      )}
      {quotes.slice(0, limit).map(({ book, mark }) => (
        <View
          key={book.id + '-' + mark.id}
          style={[
            styles.card,
            { backgroundColor: theme.surface, borderColor: theme.accent },
          ]}
        >
          <QuickPress
            accessibilityRole="button"
            accessibilityLabel={'Open quote in ' + book.title}
            style={({ pressed }) => [styles.body, pressed && styles.pressed]}
            onPress={() =>
              open({ ...book, position: mark.position, progress: undefined })
            }
          >
            <Text style={[styles.quote, ink]}>{mark.quote}</Text>
            <Text style={{ color: theme.accent }}>
              {[book.title, book.author].filter(Boolean).join(' · ')}
            </Text>
            {!!mark.note && <Text style={ink}>{mark.note}</Text>}
          </QuickPress>
          <Tool
            label={'Quote options for ' + book.title}
            icon="more"
            theme={theme}
            onPress={() => setCurrent({ book, mark })}
          />
        </View>
      ))}
      {quotes.length > limit && (
        <MenuRow
          label="More quotes"
          theme={theme}
          onPress={() => setLimit(limit + 30)}
        />
      )}
      {current &&
        (editing ? (
          <MarkEditor
            theme={theme}
            position={current.mark.position}
            mark={current.mark}
            close={close}
            save={next => change(current, next)}
          />
        ) : (
          <LibrarySheet title={current.book.title} theme={theme} close={close}>
            <MenuRow
              label="Edit quote"
              theme={theme}
              onPress={() => setEditing(true)}
            />
            {device && (
              <MenuRow
                label="Copy quote"
                theme={theme}
                onPress={async () => {
                  close();
                  try {
                    await device!.copy(current.mark.quote);
                    notify('Copied.');
                  } catch {
                    notify('Copy unavailable.');
                  }
                }}
              />
            )}
            <MenuRow
              label="Share quote"
              theme={theme}
              onPress={async () => {
                close();
                try {
                  await Share.share({
                    message: current.mark.quote + '\n— ' + current.book.title,
                  });
                } catch {
                  notify('Sharing unavailable.');
                }
              }}
            />
            <MenuRow
              label="Remove quote"
              theme={theme}
              onPress={() => {
                close();
                change(current, null);
              }}
            />
          </LibrarySheet>
        ))}
    </View>
  );
}
const styles = StyleSheet.create({
  list: { gap: 12, marginTop: 12 },
  card: { flexDirection: 'row', borderRadius: 12, borderLeftWidth: 3 },
  body: { flex: 1, padding: 14, gap: 10 },
  quote: { fontSize: 18, lineHeight: 26 },
  input: {
    minHeight: 48,
    fontSize: 16,
    borderRadius: 12,
    paddingHorizontal: 14,
  },
  pressed: { opacity: 0.7 },
});
