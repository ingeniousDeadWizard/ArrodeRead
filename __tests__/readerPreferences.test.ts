import {
  defaults,
  parseReaderSettings,
  readingColors,
  readable,
} from '../src/reader/preferences';
import { themes } from '../src/theme/themes';
import { move, ordered } from '../src/library/shelfOrder';
import { matchingBooks } from '../src/library/collections';

jest.mock('@react-native-async-storage/async-storage', () => ({
  createAsyncStorage: () => ({}),
}));

test('reading settings have a safe fallback and preserve explicit user choices', () => {
  expect(parseReaderSettings('invalid')).toEqual(defaults);
  expect(
    parseReaderSettings(
      '{"size":-8,"brightness":56,"orientation":"sideways","font":"unsafe"}',
    ),
  ).toEqual(defaults);
  const changed = {
    ...defaults,
    status: 'Details',
    palette: 'Custom',
    ink: '#112233',
    paper: '#FFFFFF',
    awake: false,
    spacing: 1.8,
    margin: 28,
    size: 22,
  };
  expect(parseReaderSettings(JSON.stringify(changed))).toEqual(changed);
  expect(readable('#111111', '#111112')).toBe(false);
  expect(readable('#FFFFFF', '#112233')).toBe(true);
});
test('reader colors remain separate across all six library themes', () => {
  for (const t of themes) {
    const initial = { ...t };
    const page = readingColors(t, { ...defaults, palette: 'Sepia' });
    expect(page.background).toBe('#F6E9CD');
    expect(readable(page.background, page.text)).toBe(true);
    expect(t).toEqual(initial);
  }
});
test('sorting a shelf and dragging do not disturb other shelf memberships', () => {
  const original = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  expect(move(original, 2, 0).map(x => x.id)).toEqual(['c', 'a', 'b']);
  expect(ordered(original, ['a', 'c']).map(x => x.id)).toEqual(['a', 'c', 'b']);
  expect(ordered(original, ['missing', 'b']).map(x => x.id)).toEqual([
    'b',
    'a',
    'c',
  ]);
  expect(move(original, -1, 2)).toBe(original);
  expect(original.map(x => x.id)).toEqual(['a', 'b', 'c']);
});
test('filtering and sorting 5000 library entries respects shelf boundaries', () => {
  const books = Array.from({ length: 5000 }, (_, i) => ({
    id: String(i),
    title: 'Book ' + i,
    format: 'EPUB',
    uri: 'file:///' + i,
    available: true,
    inLibrary: true,
    addedAt: i,
  }));
  const shelf = {
    id: 2,
    name: 'Weekend',
    bookIds: books.filter((_, i) => i % 2 === 0).map(b => b.id),
  };
  const result = matchingBooks(
    books,
    'shelves',
    shelf,
    'book',
    'Recently added',
  );
  expect(result).toHaveLength(2500);
  expect(result[0].id).toBe('4998');
  expect(result[2499].id).toBe('0');
});
