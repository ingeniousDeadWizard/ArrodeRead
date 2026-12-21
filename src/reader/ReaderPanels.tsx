import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import catalog, {
  type BookSection,
  type CatalogBook,
} from '../documents/NativeBookCatalog';
import type { Theme } from '../theme/themes';
import { LibrarySheet, MenuRow } from '../library/LibrarySheet';
import device from './NativeReaderDevice';
import { location } from './location';
import { findMatches, positionFor, type Passage } from './passages';
import type { Mark } from './preferences';

type Common = {
  theme: Theme;
  close: () => void;
  go: (position: string) => void;
};
type BookProps = Common & { book: CatalogBook; section: BookSection };

export function Contents({ theme, book, section, go, close }: BookProps) {
  const [number, setNumber] = useState('');
  const [filter, setFilter] = useState('');
  const [limit, setLimit] = useState(50);
  const pdf = book.format === 'PDF';
  const n = Number(number);
  const choices = (section.headings ?? [])
    .map((name, index) => ({ name, index }))
    .filter(item => item.name.toLowerCase().includes(filter.toLowerCase()));
  const color = { color: theme.text, backgroundColor: theme.background };
  return (
    <LibrarySheet
      theme={theme}
      title={pdf ? 'Go to page' : 'Contents'}
      close={close}
    >
      <TextInput
        accessibilityLabel={pdf ? 'Page number' : 'Part number'}
        keyboardType="number-pad"
        value={number}
        onChangeText={setNumber}
        placeholder={`1–${section.count}`}
        placeholderTextColor={theme.text}
        style={[styles.input, color]}
      />
      <MenuRow
        label="Go"
        theme={theme}
        disabled={!Number.isInteger(n) || n < 1 || n > section.count}
        onPress={() => go(positionFor(n - 1))}
      />
      {section.headings && section.headings.length > 10 && (
        <TextInput
          style={[styles.input, color]}
          accessibilityLabel="Filter chapters"
          placeholder="Filter chapters"
          placeholderTextColor={theme.text}
          value={filter}
          onChangeText={setFilter}
        />
      )}
      {choices.slice(0, limit).map(item => (
        <MenuRow
          key={item.index}
          label={item.name}
          theme={theme}
          onPress={() => go(positionFor(item.index))}
        />
      ))}
      {choices.length > limit && (
        <MenuRow
          label="More chapters"
          theme={theme}
          onPress={() => setLimit(limit + 50)}
        />
      )}
    </LibrarySheet>
  );
}

export function BookSearch({ theme, book, section, go, close }: BookProps) {
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<Passage[]>([]);
  const [status, setStatus] = useState('');
  const [running, setRunning] = useState(false);
  const job = useRef(0);
  useEffect(
    () => () => {
      job.current++;
    },
    [],
  );
  async function search() {
    const key = ++job.current;
    const term = query.trim();
    if (!term) return;
    setRunning(true);
    setHits([]);
    const found: Passage[] = [];
    let skipped = 0;
    let hasText = false;
    for (let index = 0; index < section.count; index++) {
      if (key !== job.current) return;
      if (index % 5 === 0)
        setStatus(`Searching ${index + 1} of ${section.count}…`);
      try {
        const text = await catalog!.readText(book.id, index);
        if (key !== job.current) return;
        if (text.trim()) hasText = true;
        const matches = findMatches(text, term, index, 100 - found.length);
        if (matches.length) {
          found.push(...matches);
          setHits([...found]);
          if (found.length === 100) break;
        }
      } catch {
        skipped++;
      }
    }
    if (key !== job.current) return;
    setRunning(false);
    setStatus(
      !hasText && book.format === 'PDF'
        ? 'No extractable text. Scans and some Android versions only support page images.'
        : (found.length === 100
            ? 'First 100 matches'
            : found.length + ' matches') +
            (skipped ? ' · ' + skipped + ' unreadable' : ''),
    );
  }
  function stop() {
    job.current++;
    setRunning(false);
    setStatus('Search stopped.');
  }
  return (
    <LibrarySheet title="Search in book" theme={theme} close={close}>
      <TextInput
        accessibilityLabel="Search in book"
        style={[
          styles.input,
          { backgroundColor: theme.background, color: theme.text },
        ]}
        autoFocus
        value={query}
        maxLength={160}
        placeholder="Find a phrase"
        placeholderTextColor={theme.text}
        onChangeText={v => {
          if (running) stop();
          setQuery(v);
          setHits([]);
          setStatus('');
        }}
        onSubmitEditing={search}
      />
      <MenuRow
        label={running ? 'Stop' : 'Search'}
        theme={theme}
        disabled={!query.trim()}
        onPress={running ? stop : search}
      />
      {!!status && <Text style={{ color: theme.text }}>{status}</Text>}
      {hits.map(hit => (
        <MenuRow
          key={hit.index + '-' + hit.start}
          label={`${hit.index + 1} · ${hit.text}`}
          theme={theme}
          onPress={() => go(positionFor(hit.index, hit.start))}
        />
      ))}
    </LibrarySheet>
  );
}

export function MarkList({
  theme,
  marks,
  close,
  go,
  edit,
  create,
}: Common & { marks: Mark[]; edit: (mark: Mark) => void; create: () => void }) {
  return (
    <LibrarySheet title="Bookmarks and notes" theme={theme} close={close}>
      <MenuRow
        theme={theme}
        label="Bookmark this spot"
        icon="later"
        onPress={create}
        accent
      />
      {marks.map((mark, i) => (
        <View
          key={mark.id}
          style={[styles.row, { borderColor: theme.background }]}
        >
          <View style={styles.flex}>
            <MenuRow
              theme={theme}
              label={
                mark.note ||
                mark.quote.slice(0, 88) ||
                'Bookmark ' + (marks.length - i)
              }
              onPress={() => go(mark.position)}
            />
            {mark.color !== '' && (
              <View style={[styles.stripe, { backgroundColor: mark.color }]} />
            )}
          </View>
          <View style={styles.edit}>
            <MenuRow
              label="Edit"
              accessibilityLabel={'Edit bookmark ' + (i + 1)}
              theme={theme}
              onPress={() => edit(mark)}
            />
          </View>
        </View>
      ))}
    </LibrarySheet>
  );
}

const shades = [
  ['Yellow', '#F7DB77'],
  ['Mint', '#99DEC2'],
  ['Rose', '#F9B6C7'],
  ['Blue', '#A9D5FF'],
];
export function MarkEditor({
  theme,
  close,
  mark,
  passage,
  position,
  save,
}: {
  theme: Theme;
  close: () => void;
  mark?: Mark;
  passage?: Passage;
  position: string;
  save: (next: Mark | null) => Promise<boolean>;
}) {
  const [note, setNote] = useState(mark?.note ?? '');
  const [color, setColor] = useState(
    mark?.color ?? (passage ? shades[0][1] : ''),
  );
  const [selection, setSelection] = useState({
    start: 0,
    end: passage?.text.length ?? 0,
  });
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const excerpt =
    passage?.text.slice(selection.start, selection.end) || mark?.quote || '';
  const start = (passage?.start ?? mark?.start ?? 0) + selection.start;
  const ink = { color: theme.text };
  async function commit(remove = false) {
    if (busy) return;
    setBusy(true);
    const entry = {
      id: mark?.id ?? String(Date.now()),
      note: note.trim(),
      color: excerpt ? color : '',
      start,
      quote: excerpt,
      position: passage
        ? positionFor(passage.index, start)
        : mark?.position ?? position,
    };
    if (await save(remove ? null : entry)) close();
    else {
      setBusy(false);
      setMessage('Couldn’t save. Try again.');
    }
  }
  async function action(copy: boolean) {
    try {
      if (copy) await device!.copy(excerpt);
      else await device!.lookup(excerpt);
      setMessage(copy ? 'Copied.' : '');
    } catch {
      setMessage(copy ? 'Copy unavailable.' : 'No dictionary app available.');
    }
  }
  return (
    <LibrarySheet
      title={passage ? 'Select text' : mark ? 'Edit bookmark' : 'Add bookmark'}
      theme={theme}
      close={close}
    >
      {passage ? (
        <>
          <Text style={ink}>Long press to select a phrase.</Text>
          <TextInput
            accessibilityLabel="Passage"
            multiline
            showSoftInputOnFocus={false}
            value={passage.text}
            onSelectionChange={e => {
              const range = e.nativeEvent.selection;
              if (range.end > range.start) setSelection(range);
            }}
            style={[styles.excerpt, ink, { backgroundColor: theme.background }]}
          />
        </>
      ) : (
        !!excerpt && (
          <Text style={ink} numberOfLines={5}>
            {excerpt}
          </Text>
        )
      )}
      {!!excerpt && (
        <>
          <View style={styles.colors}>
            {shades.map(([name, tint]) => (
              <Pressable
                key={name}
                accessibilityRole="radio"
                accessibilityLabel={name}
                accessibilityState={{ checked: tint === color }}
                onPress={() => setColor(tint === color ? '' : tint)}
                style={[
                  styles.swatch,
                  {
                    backgroundColor: tint,
                    borderColor: tint === color ? theme.text : theme.surface,
                  },
                ]}
              />
            ))}
          </View>
          {device && (
            <View style={styles.row}>
              <View style={styles.flex}>
                <MenuRow
                  label="Copy"
                  theme={theme}
                  onPress={() => action(true)}
                />
              </View>
              <View style={styles.flex}>
                <MenuRow
                  label="Look up"
                  theme={theme}
                  onPress={() => action(false)}
                />
              </View>
            </View>
          )}
        </>
      )}
      <TextInput
        accessibilityLabel="Note"
        placeholder="Add a note"
        placeholderTextColor={theme.text}
        value={note}
        multiline
        maxLength={2000}
        onChangeText={setNote}
        style={[styles.input, ink, { backgroundColor: theme.background }]}
      />
      {!!message && (
        <Text accessibilityRole="alert" style={ink}>
          {message}
        </Text>
      )}
      <MenuRow
        label="Save bookmark"
        accent
        theme={theme}
        disabled={busy}
        onPress={() => commit()}
      />
      {mark && (
        <MenuRow
          label="Delete bookmark"
          theme={theme}
          disabled={busy}
          onPress={() => commit(true)}
        />
      )}
    </LibrarySheet>
  );
}

export function passageNear(
  section: BookSection,
  position: string,
): Passage | undefined {
  const { index, offset } = location(position);
  const text = section.text ?? '';
  if (!text.trim()) return;
  const point =
    Number(position.split(':')[3]) || Math.floor(offset * text.length);
  const start = Math.max(0, Math.min(point, text.length - 1) - 100);
  return { index, start, text: text.slice(start, start + 1500) };
}

const styles = StyleSheet.create({
  input: {
    minHeight: 48,
    borderRadius: 12,
    padding: 12,
    fontSize: 16,
    marginVertical: 6,
  },
  row: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1 },
  flex: { flex: 1 },
  edit: { width: 84 },
  stripe: { height: 3, borderRadius: 2 },
  excerpt: {
    maxHeight: 200,
    minHeight: 72,
    borderRadius: 12,
    padding: 12,
    fontSize: 16,
  },
  colors: {
    flexDirection: 'row',
    gap: 12,
    justifyContent: 'center',
    marginVertical: 12,
  },
  swatch: { width: 48, height: 48, borderRadius: 24, borderWidth: 3 },
});
