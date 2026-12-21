import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, PermissionsAndroid } from 'react-native';
import { libraryMessages, useBookNotice } from '../library/useBookNotice';
import { importBook } from '../library/importBook';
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

type Operation = 'update' | 'refresh' | 'membership';

export function useDocuments(discovery: Format[] = defaultDiscovery) {
  const supported = catalog?.scanFormats ? formats : legacyFormats;
  const [books, setBooks] = useState<CatalogBook[]>([]);
  const [access, setAccess] = useState('manual');
  const [pending, setPending] = useState<Operation>();
  const { message, notify } = useBookNotice();
  const working = useRef(false);

  const run = useCallback(
    async (
      operation: () => Promise<void>,
      kind: Operation = 'update',
      failureMessage = 'Couldn’t update documents. Check access and try again.',
    ) => {
      if (working.current) return;
      if (!catalog) {
        notify('Rebuild the Android app to enable All Documents.');
        return;
      }
      working.current = true;
      setPending(kind);
      notify('');
      try {
        await operation();
      } catch {
        notify(failureMessage);
      } finally {
        working.current = false;
        setPending(undefined);
      }
    },
    [notify],
  );

  const loaded = useRef(false);
  const refresh = useCallback(async () => {
    if (!catalog) return;
    const permission = await catalog.access();
    setAccess(permission);
    // Only load the cache on first open or when scanning is unavailable.
    // Keep the current rows in place while a fresh scan runs.
    if (!loaded.current || permission !== 'granted') {
      setBooks(await catalog.documents(false));
      loaded.current = true;
    }
    if (permission === 'granted') {
      if (typeof catalog.scanFormats === 'function') {
        await catalog.scanFormats(discovery);
        setBooks(await catalog.documents(false));
      } else {
        setBooks(await catalog.documents(true));
      }
    }
  }, [discovery]);

  useEffect(() => {
    run(refresh);
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') run(refresh);
    });
    return () => subscription.remove();
  }, [refresh, run]);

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
        setBooks(await storage.documents(false));
      notify(messages[result.status]);
    });
  }

  function toggleLibrary(book: CatalogBook) {
    return run(
      async () => {
        if (!catalog) return;
        await catalog.setInLibrary(book.id, !book.inLibrary);
        setBooks(current =>
          current.map(item =>
            item.id === book.id
              ? { ...item, inLibrary: !book.inLibrary }
              : item,
          ),
        );
        notify(
          book.inLibrary ? libraryMessages.removed : libraryMessages.added,
        );
      },
      'membership',
      book.inLibrary ? libraryMessages.removeFailed : libraryMessages.addFailed,
    );
  }

  return {
    books,
    supported,
    access,
    busy: pending !== undefined,
    updating: pending === 'update' || pending === 'refresh',
    refreshing: pending === 'refresh',
    message,
    requestAccess,
    chooseFile,
    toggleLibrary,
    refresh: () => run(refresh, 'refresh'),
  };
}
