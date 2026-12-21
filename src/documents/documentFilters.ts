import type { CatalogBook } from './NativeBookCatalog';

export const documentSorts = [
  'File name',
  'Title',
  'Author',
  'Recently opened',
  'Recently added',
  'File size',
] as const;
export const memberships = ['All', 'In Library', 'Not in Library'] as const;
export const readingFilters = ['All', 'Unread', 'Reading', 'Finished'] as const;
export type DocumentFilters = {
  sort: (typeof documentSorts)[number];
  format: string;
  membership: (typeof memberships)[number];
  status: (typeof readingFilters)[number];
  // undefined means all folders. null matches providers without a path.
  folder?: string | null;
};

export const defaults: DocumentFilters = {
  sort: 'File name',
  format: 'All',
  membership: 'All',
  status: 'All',
};

function status(book: CatalogBook) {
  if (book.readingStatus === 'finished') return 'Finished';
  if (book.readingStatus === 'reading' || book.openedAt || book.progress)
    return 'Reading';
  return 'Unread';
}

export function matchingDocuments(
  books: CatalogBook[],
  query: string,
  filters: DocumentFilters,
) {
  const search = query.trim().toLowerCase();
  const result = books.filter(
    book =>
      (filters.format === 'All' || book.format === filters.format) &&
      (filters.membership === 'All' ||
        book.inLibrary === (filters.membership === 'In Library')) &&
      (filters.status === 'All' || status(book) === filters.status) &&
      (filters.folder === undefined ||
        (book.folder ?? null) === filters.folder) &&
      (!search ||
        [book.title, book.fileTitle, book.author].some(value =>
          value?.toLowerCase().includes(search),
        )),
  );
  // The catalog is already ordered by file name, even while titles load.
  if (filters.sort === 'File name') return result;
  return result.sort((a, b) => {
    let order = 0;
    switch (filters.sort) {
      case 'Author':
        order =
          a.author && b.author
            ? a.author.localeCompare(b.author)
            : Number(!!b.author) - Number(!!a.author);
        break;
      case 'Recently opened':
        order = (b.openedAt ?? 0) - (a.openedAt ?? 0);
        break;
      case 'Recently added':
        order = (b.fileAddedAt ?? 0) - (a.fileAddedAt ?? 0);
        break;
      case 'File size':
        order = (b.fileSize ?? -1) - (a.fileSize ?? -1);
        break;
    }
    return order || a.title.localeCompare(b.title);
  });
}
