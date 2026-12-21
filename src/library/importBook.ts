import { TurboModuleRegistry } from 'react-native';
import type { DocumentPickerResponseOpenLongTerm } from '@react-native-documents/picker';

import {
  formats,
  identifyBook,
  pickerTypes,
  type Format,
} from '../documents/formats';

export type BookReference = {
  uri: string;
  bookmark: string;
  title: string;
  format: Format;
};

type ImportResult =
  | { status: 'imported'; book: BookReference }
  | { status: 'duplicate'; uri: string }
  | {
      status:
        | 'unavailable'
        | 'cancelled'
        | 'pickFailed'
        | 'accessDenied'
        | 'unsupported'
        | 'saveFailed';
    };

export async function importBook(
  books: readonly Pick<BookReference, 'uri'>[],
  saveBook: (book: BookReference) => Promise<void>,
  supported: Format[] = formats,
): Promise<ImportResult> {
  // Loading the picker package requires an APK that includes its native module.
  if (!TurboModuleRegistry.get('RNDocumentPicker')) {
    return { status: 'unavailable' };
  }
  const picker: typeof import('@react-native-documents/picker') = require('@react-native-documents/picker');
  let file: DocumentPickerResponseOpenLongTerm;
  try {
    [file] = await picker.pick({
      mode: 'open',
      requestLongTermAccess: true,
      type: pickerTypes(supported),
      allowMultiSelection: false,
      allowVirtualFiles: false,
    });
  } catch (error) {
    if (
      picker.isErrorWithCode(error) &&
      error.code === picker.errorCodes.OPERATION_CANCELED
    ) {
      return { status: 'cancelled' };
    }
    return { status: 'pickFailed' };
  }

  // Releasing access to a duplicate would also break the existing entry.
  if (books.some(book => book.uri === file.uri)) {
    return { status: 'duplicate', uri: file.uri };
  }
  if (file.bookmarkStatus !== 'success') {
    return { status: 'accessDenied' };
  }

  async function discard(status: 'unsupported' | 'saveFailed') {
    // Some providers reject release requests. Preserve the original failure.
    await picker.releaseLongTermAccess([file.uri]).catch(() => undefined);
    return { status };
  }

  const metadata = identifyBook(file.name, file.type, supported);
  if (
    file.error ||
    file.isVirtual ||
    file.size === 0 ||
    !file.hasRequestedType ||
    !metadata
  ) {
    return discard('unsupported');
  }

  const book: BookReference = {
    uri: file.uri,
    bookmark: file.bookmark,
    ...metadata,
  };
  try {
    await saveBook(book);
    return { status: 'imported', book };
  } catch {
    return discard('saveFailed');
  }
}
