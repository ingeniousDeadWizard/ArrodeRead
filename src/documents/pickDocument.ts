import { importBook } from '../library/importBook';
import catalog, { type CatalogBook } from './NativeBookCatalog';
import { formats, legacyFormats } from './formats';

export function supportedFormats() {
  return catalog?.scanFormats ? formats : legacyFormats;
}

export const importMessages = {
  imported: 'Added to All Documents.',
  duplicate: 'This document is already listed.',
  cancelled: '',
  unsupported: 'Choose a nonempty file in a supported book format.',
  unavailable: 'File selection is unavailable in this build.',
  pickFailed: 'Couldn’t select the document. Please try again.',
  accessDenied: 'Couldn’t keep access to this file. Try a local file.',
  saveFailed: 'Couldn’t save this document. Try again.',
};

export function pickDocument(books: CatalogBook[]) {
  const storage = catalog;
  if (!storage) return Promise.resolve({ status: 'unavailable' } as const);
  return importBook(
    books.filter(book => book.available),
    book => storage.addFile(book.uri, book.bookmark, book.title, book.format),
    supportedFormats(),
  );
}
