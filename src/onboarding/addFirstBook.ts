import catalog from '../documents/NativeBookCatalog';
import { importMessages, pickDocument } from '../documents/pickDocument';

// Importing creates a document. Only this explicit action also puts it on
// the Library shelf. A retry can use the saved document and its file grant.
export async function addFirstBook() {
  if (!catalog) return { added: false, message: importMessages.unavailable };
  try {
    const books = await catalog.documents(false);
    const result = await pickDocument(books);
    if (result.status !== 'imported' && result.status !== 'duplicate') {
      return { added: false, message: importMessages[result.status] };
    }
    const entry =
      result.status === 'duplicate'
        ? books.find(book => book.uri === result.uri)
        : (await catalog.documents(false)).find(
            book => book.uri === result.book.uri,
          );
    if (!entry) return { added: false, message: importMessages.saveFailed };
    if (!entry.inLibrary) await catalog.setInLibrary(entry.id, true);
    return { added: true, message: '' };
  } catch {
    return {
      added: false,
      message:
        'Couldn’t add this book to Library. Try again or add it later from All Documents.',
    };
  }
}
