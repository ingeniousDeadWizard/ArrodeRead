import {
  matchingBooks,
  readingSummary,
  setShelfBooks,
} from '../src/library/collections';
import type { CatalogBook } from '../src/documents/NativeBookCatalog';
import { location, readingProgress } from '../src/reader/location';

const a: CatalogBook = {
  id: 'a',
  title: 'North',
  author: 'Zed',
  uri: 'a',
  inLibrary: true,
  available: true,
  format: 'EPUB',
  favorite: true,
  readingStatus: 'finished',
  addedAt: 5,
  openedAt: 20,
  readSeconds: 55,
};
const b: CatalogBook = {
  ...a,
  id: 'b',
  title: 'South',
  fileTitle: 'Other',
  author: 'Alan',
  favorite: false,
  readingStatus: 'reading',
  addedAt: 8,
  openedAt: 12,
  readSeconds: 10,
};
const books = [a, b, { ...a, id: 'c', inLibrary: false }];

test('favorite and status overlap while unselected documents stay out of every collection', () => {
  expect(matchingBooks(books, 'favorites', undefined, '', 'Title')).toEqual([
    a,
  ]);
  expect(matchingBooks(books, 'finished', undefined, '', 'Title')).toEqual([a]);
  expect(matchingBooks(books, 'reading', undefined, '', 'Title')).toEqual([b]);
  expect(matchingBooks(books, 'later', undefined, '', 'Title')).toEqual([]);
  expect(readingSummary([a, b])).toEqual({
    total: 2,
    opened: 2,
    reading: 1,
    finished: 1,
    favorites: 1,
    seconds: 65,
  });
});

test('a fresh statistics period counts only new activity and leaves collections intact', () => {
  const period = { since: 30, seconds: { a: 55, b: 10 } };
  expect(readingSummary([a, b], period)).toEqual({
    total: 2,
    opened: 0,
    seconds: 0,
    reading: 1,
    finished: 1,
    favorites: 1,
  });
  const reopened = { ...a, openedAt: 36, readSeconds: 67 };
  expect(readingSummary([reopened, b], period)).toMatchObject({
    opened: 1,
    seconds: 12,
  });
  expect(readingSummary([a, b]).seconds).toBe(65);
});

test('book search and all sort orders preserve the underlying order', () => {
  expect(
    matchingBooks(books, 'library', undefined, '  ALAN ', 'Title'),
  ).toEqual([b]);
  expect(matchingBooks(books, 'library', undefined, 'OTHER', 'Title')).toEqual([
    b,
  ]);
  expect(matchingBooks(books, 'library', undefined, '', 'Author')).toEqual([
    b,
    a,
  ]);
  expect(
    matchingBooks(books, 'library', undefined, '', 'Recently added'),
  ).toEqual([b, a]);
  expect(matchingBooks(books, 'library', undefined, '', 'Last opened')).toEqual(
    [a, b],
  );
  expect(books[0]).toBe(a);
});

test('a shelf uses unique ids and can remove a selection without affecting a second shelf', () => {
  const shelf = { id: 2, name: 'Shelf', bookIds: ['a'] };
  const both = setShelfBooks(shelf, [a, b], true);
  expect(both.bookIds).toEqual(['a', 'b']);
  const one = setShelfBooks(both, [a], false);
  expect(matchingBooks(books, 'shelves', one, '', 'Title')).toEqual([b]);
  expect(shelf.bookIds).toEqual(['a']);
});

test('the reader restores valid offsets and bounds progress for pages and flowing text', () => {
  expect(location('3:0.25')).toEqual({ index: 3, offset: 0.25 });
  expect(location('-3:bad')).toEqual({ index: 0, offset: 0 });
  expect(location()).toEqual({ index: 0, offset: 0 });
  expect(readingProgress(1, 4, 0.5, true)).toBe(0.375);
  expect(readingProgress(1, 4, 0, false)).toBe(0.5);
  expect(readingProgress(0, 0, 1, true)).toBe(0);
});
