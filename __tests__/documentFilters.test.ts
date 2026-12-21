import {
  defaults,
  matchingDocuments,
  type DocumentFilters,
} from '../src/documents/documentFilters';
import type { CatalogBook } from '../src/documents/NativeBookCatalog';
import { magnify, originalSize } from '../src/reader/magnification';

const base: CatalogBook = {
  id: 'b',
  title: 'Bravo',
  fileTitle: 'Another title',
  uri: 'file:///test',
  format: 'EPUB',
  inLibrary: false,
  available: true,
};
const books: CatalogBook[] = [
  { ...base, author: 'Amy', fileSize: 700, fileAddedAt: 5, folder: 'Books' },
  {
    ...base,
    id: 'c',
    title: 'Charlie',
    author: 'Bea',
    fileSize: 1200,
    fileAddedAt: 10,
    openedAt: 5,
    readingStatus: 'finished',
    inLibrary: true,
  },
  {
    ...base,
    id: 'a',
    title: 'Alpha',
    openedAt: 10,
    readingStatus: 'reading',
    folder: 'Books',
  },
];
const ids = (filters: Partial<DocumentFilters>, query = '') =>
  matchingDocuments(books, query, { ...defaults, ...filters }).map(b => b.id);
test('sorts documents by file metadata independently of Library dates', () => {
  expect(ids({ sort: 'Title' })).toEqual(['a', 'b', 'c']);
  expect(ids({ sort: 'Author' })).toEqual(['b', 'c', 'a']);
  expect(ids({ sort: 'Recently added' })).toEqual(['c', 'b', 'a']);
  expect(ids({ sort: 'Recently opened' })).toEqual(['a', 'c', 'b']);
  expect(ids({ sort: 'File size' })).toEqual(['c', 'b', 'a']);
  expect(ids({})).toEqual(['b', 'c', 'a']);
});
test('unknown folders, unread, reading, and finished can each be found', () => {
  expect(
    ids({ folder: null, status: 'Finished', membership: 'In Library' }),
  ).toEqual(['c']);
  expect(ids({ status: 'Unread', folder: 'Books' }, 'Amy')).toEqual(['b']);
  expect(ids({ membership: 'Not in Library', status: 'Reading' })).toEqual([
    'a',
  ]);
});
test('zoom keeps the touched document coordinates stationary, supports panning and clamps at the edges', () => {
  const point = { x: 150, y: 300 };
  const zoom = magnify(originalSize, 2, point, point, 400);
  expect(zoom).toEqual({ scale: 2, left: 150, shift: 150 });
  expect(magnify(zoom, 1, point, { ...point, x: 100 }, 400).left).toBe(200);
  expect(magnify(zoom, 0.5, point, point, 400)).toEqual(originalSize);
  expect(magnify(zoom, 20, point, { x: -1000, y: 300 }, 400).left).toBe(800);
});
