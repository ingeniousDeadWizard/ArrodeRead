import { TurboModuleRegistry } from 'react-native';
import {
  pick,
  releaseLongTermAccess,
  type DocumentPickerResponseOpenLongTerm,
} from '@react-native-documents/picker';
import { importBook, type BookReference } from '../src/library/importBook';

jest.mock('react-native', () => ({ TurboModuleRegistry: { get: jest.fn() } }));
jest.mock('@react-native-documents/picker', () => ({
  pick: jest.fn(),
  releaseLongTermAccess: jest.fn(),
  errorCodes: { OPERATION_CANCELED: 'OPERATION_CANCELED' },
  isErrorWithCode: (error: Error) => 'code' in error,
}));

const file: DocumentPickerResponseOpenLongTerm = {
  uri: 'content://documents/Books%2FA.pdf',
  bookmarkStatus: 'success',
  bookmark: 'opaque-bookmark',
  name: 'A. Tale.PDF',
  size: 1024,
  type: 'application/pdf',
  nativeType: 'application/pdf',
  hasRequestedType: true,
  isVirtual: false,
  convertibleToMimeTypes: null,
  error: null,
};
const reference: BookReference = {
  uri: file.uri,
  bookmark: file.bookmark,
  title: 'A. Tale',
  format: 'PDF',
};

const saveBook = jest.fn<Promise<void>, [BookReference]>();
const selectFile = jest.mocked(pick);
const release = jest.mocked(releaseLongTermAccess);

beforeEach(() => {
  jest.resetAllMocks();
  jest.mocked(TurboModuleRegistry.get).mockReturnValue({});
  selectFile.mockResolvedValue([file]);
  release.mockResolvedValue([{ status: 'success', uri: file.uri }]);
  saveBook.mockResolvedValue(undefined);
});

test('asks for one book and saves a reference to the original PDF', async () => {
  const result = await importBook([], saveBook);
  expect(selectFile).toHaveBeenCalledWith({
    mode: 'open',
    requestLongTermAccess: true,
    type: expect.arrayContaining([
      'application/epub+zip',
      'application/pdf',
      'application/zip',
      'text/plain',
      'application/x-fictionbook+xml',
    ]),
    allowMultiSelection: false,
    allowVirtualFiles: false,
  });
  expect(saveBook).toHaveBeenCalledWith(reference);
  expect(result).toEqual({ status: 'imported', book: reference });
  expect(release).not.toHaveBeenCalled();
});

test('accepts an EPUB even if the provider omits its name and size', async () => {
  const type = 'application/epub+zip';
  const uri = 'content://documents/42';
  selectFile.mockResolvedValue([
    { ...file, type, nativeType: type, uri, name: null, size: null },
  ]);
  await importBook([reference], saveBook);
  expect(saveBook).toHaveBeenCalledWith({
    uri,
    bookmark: file.bookmark,
    title: 'EPUB',
    format: 'EPUB',
  });
});

test('keeps an existing grant when the same URI is selected again', async () => {
  selectFile.mockResolvedValue([{ ...file, name: 'Renamed.pdf', size: 0 }]);
  expect(await importBook([reference], saveBook)).toEqual({
    status: 'duplicate',
    uri: file.uri,
  });
  expect(saveBook).not.toHaveBeenCalled();
  expect(release).not.toHaveBeenCalled();
});

test('stops when the installed Android build lacks the picker', async () => {
  jest.mocked(TurboModuleRegistry.get).mockReturnValue(null);
  expect(await importBook([], saveBook)).toEqual({ status: 'unavailable' });
  expect(selectFile).not.toHaveBeenCalled();
  expect(saveBook).not.toHaveBeenCalled();
});

test.each([
  ['OPERATION_CANCELED', 'cancelled'],
  ['OTHER_ERROR', 'pickFailed'],
])('handles picker error %s without saving a book', async (code, status) => {
  selectFile.mockRejectedValue({ code });
  expect(await importBook([], saveBook)).toEqual({ status });
  expect(saveBook).not.toHaveBeenCalled();
  expect(release).not.toHaveBeenCalled();
});

test('refuses temporary access without releasing a grant it never got', async () => {
  selectFile.mockResolvedValue([
    { ...file, bookmarkStatus: 'error', bookmarkError: 'denied' },
  ]);
  expect(await importBook([], saveBook)).toEqual({ status: 'accessDenied' });
  expect(saveBook).not.toHaveBeenCalled();
  expect(release).not.toHaveBeenCalled();
});

test.each([
  { size: 0 },
  { type: 'text/plain' },
  { hasRequestedType: false },
  { isVirtual: true },
  { error: 'No metadata' },
])('releases access to a rejected book with %j', async fields => {
  selectFile.mockResolvedValue([{ ...file, ...fields }]);
  expect(await importBook([], saveBook)).toEqual({ status: 'unsupported' });
  expect(saveBook).not.toHaveBeenCalled();
  expect(release).toHaveBeenCalledWith([file.uri]);
});

test('tries to release a new grant if saving fails, even if cleanup fails', async () => {
  saveBook.mockRejectedValue(new Error('Storage full'));
  release.mockRejectedValue(new Error('Provider disconnected'));
  expect(await importBook([], saveBook)).toEqual({ status: 'saveFailed' });
  expect(release).toHaveBeenCalledWith([file.uri]);
});

test.each([
  ['Two.Cities.FB2', 'application/xml', 'FB2', 'Two.Cities'],
  ['Volume.Fb2.Zip', 'application/zip', 'FB2.ZIP', 'Volume'],
  ['One.fb2', 'application/octet-stream', 'FB2', 'One'],
  ['Notes.txt', 'text/plain', 'TXT', 'Notes'],
])(
  'catalogs %s by its complete extension',
  async (name, type, format, title) => {
    selectFile.mockResolvedValue([{ ...file, name, type, nativeType: type }]);
    await importBook([], saveBook);
    expect(saveBook).toHaveBeenCalledWith({ ...reference, format, title });
  },
);

test.each([
  ['other.zip', 'application/zip'],
  ['other.xml', 'application/xml'],
  ['other.bin', 'application/octet-stream'],
  ['notes.fb2.zip.exe', 'application/zip'],
])('rejects unrelated file %s from a generic provider', async (name, type) => {
  selectFile.mockResolvedValue([{ ...file, name, type, nativeType: type }]);
  expect(await importBook([], saveBook)).toEqual({ status: 'unsupported' });
  expect(saveBook).not.toHaveBeenCalled();
  expect(release).toHaveBeenCalledWith([file.uri]);
});
