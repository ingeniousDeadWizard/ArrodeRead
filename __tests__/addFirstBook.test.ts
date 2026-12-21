import catalog, { type CatalogBook } from '../src/documents/NativeBookCatalog';
import { importBook } from '../src/library/importBook';
import { addFirstBook } from '../src/onboarding/addFirstBook';

jest.mock('../src/documents/NativeBookCatalog', () => ({
  documents: jest.fn(),
  setInLibrary: jest.fn(),
  addFile: jest.fn(),
}));
jest.mock('../src/library/importBook', () => ({ importBook: jest.fn() }));

const native = jest.mocked(catalog!);
const book = {
  title: 'Rain',
  format: 'EPUB' as const,
  uri: 'content://rain',
  bookmark: 'token',
};
const row: CatalogBook = {
  ...book,
  id: 'id-1',
  available: true,
  inLibrary: false,
};

beforeEach(() => {
  jest.resetAllMocks();
  native.documents.mockResolvedValue([row]);
  jest
    .mocked(importBook)
    .mockResolvedValue({ status: 'duplicate', uri: book.uri });
});

test('adds the chosen document to Library by its catalog id without scanning', async () => {
  native.documents.mockResolvedValueOnce([]);
  jest.mocked(importBook).mockImplementation(async (_, save) => {
    await save(book);
    return { status: 'imported', book };
  });
  expect((await addFirstBook()).added).toBe(true);
  expect(native.addFile).toHaveBeenCalledWith(
    book.uri,
    book.bookmark,
    book.title,
    book.format,
  );
  expect(native.documents.mock.calls).toEqual([[false], [false]]);
  expect(native.setInLibrary).toHaveBeenCalledWith(row.id, true);
});

test('a failed shelf save can be retried without importing a duplicate', async () => {
  native.setInLibrary.mockRejectedValueOnce(new Error('Write failed'));
  expect((await addFirstBook()).added).toBe(false);
  expect((await addFirstBook()).added).toBe(true);
  expect(native.addFile).not.toHaveBeenCalled();
  expect(native.setInLibrary).toHaveBeenLastCalledWith(row.id, true);
});

test('cancelling selection leaves the catalog unchanged', async () => {
  jest.mocked(importBook).mockResolvedValue({ status: 'cancelled' });
  expect(await addFirstBook()).toEqual({ added: false, message: '' });
  expect(native.addFile).not.toHaveBeenCalled();
  expect(native.setInLibrary).not.toHaveBeenCalled();
});
