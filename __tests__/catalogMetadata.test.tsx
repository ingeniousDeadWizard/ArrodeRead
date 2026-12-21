import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import catalog, { type CatalogBook } from '../src/documents/NativeBookCatalog';
import { useCatalogBooks } from '../src/documents/useCatalogBooks';

jest.mock('../src/documents/NativeBookCatalog', () => ({
  readMetadata: jest.fn(),
}));

test('a rescan supersedes an older pending cover for the same document', async () => {
  const book: CatalogBook = {
    id: '1',
    uri: 'content://books/1',
    title: 'Old',
    format: 'EPUB',
    inLibrary: true,
    available: true,
    needsMetadata: true,
  };
  const native = jest.mocked(catalog!);
  let finish!: (metadata: { title: string }) => void;
  native.readMetadata.mockReturnValueOnce(
    new Promise(resolve => {
      finish = resolve;
    }),
  );
  let state!: ReturnType<typeof useCatalogBooks>;
  function Catalog() {
    state = useCatalogBooks();
    return null;
  }
  let app!: ReactTestRenderer;
  jest.useFakeTimers();
  try {
    await act(async () => {
      app = create(<Catalog />);
    });
    act(() => state.replaceBooks([book]));
    act(() => {
      jest.advanceTimersByTime(32);
    });
    expect(native.readMetadata).toHaveBeenCalledWith(book.id);
    const updated = {
      ...book,
      title: 'Updated',
      coverUri: 'file:///cache/fresh.jpg',
      needsMetadata: false,
    };
    act(() => state.replaceBooks([updated]));
    await act(async () => {
      finish({ title: 'Outdated' });
    });
    expect(state.books).toEqual([updated]);
    expect(native.readMetadata).toHaveBeenCalledTimes(1);
  } finally {
    act(() => app.unmount());
    jest.useRealTimers();
  }
});
