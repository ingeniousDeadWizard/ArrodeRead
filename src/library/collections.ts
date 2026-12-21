import type {
  BookChange,
  CatalogBook,
  CustomShelf,
} from '../documents/NativeBookCatalog';

export const collectionNames = {
  library: 'Library',
  reading: 'Reading Now',
  favorites: 'Favorites',
  later: 'To Read',
  finished: 'Finished',
  shelves: 'Bookshelves',
  create: 'Create Bookshelf',
  quotes: 'Quotes',
  statistics: 'Reading Statistics',
};
export type Collection = keyof typeof collectionNames;
export const readingStates = {
  later: 'To Read',
  reading: 'Reading Now',
  finished: 'Finished',
  none: 'Clear reading status',
};
export const sorts = [
  'Title',
  'Author',
  'Recently added',
  'Last opened',
] as const;
export type Sort = (typeof sorts)[number];

export function matchingBooks(
  books: CatalogBook[],
  collection: Collection,
  shelf: CustomShelf | undefined,
  query: string,
  sort: Sort,
) {
  const search = query.trim().toLowerCase();
  const ids = shelf && new Set(shelf.bookIds);
  return books
    .filter(book => {
      if (!book.inLibrary) return false;
      if (ids && !ids.has(book.id)) return false;
      if (collection === 'favorites' && !book.favorite) return false;
      if (
        (collection === 'later' ||
          collection === 'reading' ||
          collection === 'finished') &&
        book.readingStatus !== collection
      )
        return false;
      return (
        !search ||
        [book.title, book.author, book.fileTitle].some(value =>
          value?.toLowerCase().includes(search),
        )
      );
    })
    .sort((a, b) => {
      let order = 0;
      if (sort === 'Recently added')
        order = (b.addedAt ?? 0) - (a.addedAt ?? 0);
      if (sort === 'Last opened') order = (b.openedAt ?? 0) - (a.openedAt ?? 0);
      if (sort === 'Author')
        order = (a.author || '\uffff').localeCompare(b.author || '\uffff');
      return order || a.title.localeCompare(b.title);
    });
}

export function bookChange(book: CatalogBook): BookChange {
  return {
    id: book.id,
    inLibrary: book.inLibrary,
    favorite: !!book.favorite,
    readingStatus: book.readingStatus ?? 'none',
  };
}

export function setShelfBooks(
  shelf: CustomShelf,
  books: CatalogBook[],
  add: boolean,
) {
  const ids = new Set(shelf.bookIds);
  for (const book of books) {
    if (add) ids.add(book.id);
    else ids.delete(book.id);
  }
  return { ...shelf, bookIds: [...ids] };
}

export function readingSummary(books: CatalogBook[]) {
  return {
    total: books.length,
    opened: books.filter(b => b.openedAt).length,
    reading: books.filter(b => b.readingStatus === 'reading').length,
    finished: books.filter(b => b.readingStatus === 'finished').length,
    favorites: books.filter(b => b.favorite).length,
    seconds: Math.floor(
      books.reduce((sum, b) => sum + (b.readSeconds ?? 0), 0),
    ),
  };
}
