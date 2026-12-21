import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, PermissionsAndroid } from 'react-native';
import { useCatalogActions } from './useCatalogActions';
import { importBook } from '../library/importBook';
import { useCatalogBooks } from './useCatalogBooks';
import catalog, { type CatalogBook } from './NativeBookCatalog';
import {
  defaultDiscovery,
  formats,
  legacyFormats,
  type Format,
} from './formats';

const messages = {
  imported: 'Added to All Documents.',
  duplicate: 'This document is already listed.',
  cancelled: '',
  unsupported: 'Choose a nonempty file in a supported book format.',
  unavailable: 'Rebuild the Android app to enable file selection.',
  pickFailed: 'Couldn’t select the document. Please try again.',
  accessDenied: 'Couldn’t keep access to this file. Try a local file.',
  saveFailed: 'Couldn’t save this document. Try again.',
};

export function useDocuments(discovery: Format[] = defaultDiscovery) {
  const [reading, setReading] = useState<CatalogBook>();
  const supported = catalog?.scanFormats ? formats : legacyFormats;
  const {
    books,
    setBooks,
    replaceBooks,
    updateReading,
    onViewableItemsChanged,
  } = useCatalogBooks(!!reading);
  const [access, setAccess] = useState('manual');
  const { notice, notify, editBooks, pending, changeMembership, run } =
    useCatalogActions(setBooks);

  const loaded = useRef(false);
  const refresh = useCallback(async () => {
    if (!catalog) return;
    const permission = await catalog.access();
    setAccess(permission);
    // Only load the cache on first open or when scanning is unavailable.
    // Keep the current rows in place while a fresh scan runs.
    if (!loaded.current || permission !== 'granted') {
      replaceBooks(await catalog.documents(false));
      loaded.current = true;
    }
    if (permission === 'granted') {
      if (typeof catalog.scanFormats === 'function') {
        await catalog.scanFormats(discovery);
        replaceBooks(await catalog.documents(false));
      } else {
        replaceBooks(await catalog.documents(true));
      }
    }
  }, [discovery, replaceBooks]);

  useEffect(() => {
    run(refresh);
  }, [refresh, run]);

  useEffect(() => {
    if (reading) return;
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') run(refresh);
    });
    return () => subscription.remove();
  }, [reading, refresh, run]);

  function requestAccess() {
    return run(async () => {
      if (access === 'legacy') {
        await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.READ_EXTERNAL_STORAGE,
        );
        await refresh();
      } else {
        await catalog?.openAccessSettings();
      }
    });
  }

  function chooseFile() {
    return run(async () => {
      const storage = catalog;
      if (!storage) return;
      const result = await importBook(
        books.filter(book => book.available),
        async book => {
          await storage.addFile(
            book.uri,
            book.bookmark,
            book.title,
            book.format,
          );
        },
        supported,
      );
      if (result.status === 'imported')
        replaceBooks(await storage.documents(false));
      notify(messages[result.status]);
    });
  }

  const open = useCallback(
    (book: CatalogBook) => {
      if (!book.available) {
        notify('Access unavailable. Choose the file again.');
        return;
      }
      if (!catalog?.readSection) {
        notify('Update ArrodeRead to open documents.');
        return;
      }
      notify('');
      setReading(book);
    },
    [notify],
  );

  async function finish() {
    if (!reading) return;
    await editBooks(
      [{ ...reading, readingStatus: 'reading' }],
      { readingStatus: 'finished' },
      'Marked as finished.',
    );
  }
  return {
    reading,
    open,
    finish,
    updateReading,
    closeReader: () => setReading(undefined),
    books,
    onViewableItemsChanged,
    supported,
    access,
    busy: pending !== undefined,
    updating: pending === 'update' || pending === 'refresh',
    refreshing: pending === 'refresh',
    notice,
    requestAccess,
    chooseFile,
    changeMembership,
    refresh: () => run(refresh, 'refresh'),
  };
}
