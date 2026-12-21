import { useCallback, useEffect, useState } from 'react';
import catalog, {
  type CatalogBook,
  type CustomShelf,
} from '../documents/NativeBookCatalog';
import { useCatalogActions } from '../documents/useCatalogActions';
import { scanDocuments, useCatalogBooks } from '../documents/useCatalogBooks';
import { defaultDiscovery, type Format } from '../documents/formats';

export function useLibrary(
  reading = false,
  discovery: Format[] = defaultDiscovery,
) {
  const { books, setBooks, replaceBooks, updateReading, revision } =
    useCatalogBooks(reading);
  const { notice, changeMembership, pending, notify, run, editBooks } =
    useCatalogActions(setBooks);
  const [shelves, setShelves] = useState<CustomShelf[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>(
    catalog ? 'loading' : 'ready',
  );

  const load = useCallback(
    async (rescan: boolean) => {
      if (!catalog) return;
      const scan = rescan && (await catalog.access()) === 'granted';
      const [rows, savedShelves] = await Promise.all([
        scan ? scanDocuments(catalog, discovery) : catalog.documents(false),
        catalog.shelves?.() ?? [],
      ]);
      // Discovery updates All Documents. Only chosen books belong in Library.
      return () => {
        replaceBooks(rows.filter(book => book.inLibrary));
        setShelves(savedShelves);
        setStatus('ready');
      };
    },
    [discovery, replaceBooks],
  );

  useEffect(() => {
    let active = true;
    load(false)
      .then(apply => {
        if (active) apply?.();
      })
      .catch(() => {
        if (active) setStatus('error');
      });
    return () => {
      active = false;
    };
  }, [load]);

  function refresh() {
    return run(
      async () => {
        const apply = await load(true);
        apply?.();
      },
      'refresh',
      'Couldn’t refresh Library. Check access and try again.',
    );
  }

  function changeShelf(
    previous: CustomShelf | undefined,
    next: CustomShelf | undefined,
    message: string,
    onCreated?: (id: number) => void,
  ) {
    function save(
      from: CustomShelf | undefined,
      to: CustomShelf | undefined,
      undo: boolean,
    ) {
      return run(
        async () => {
          let saved: CustomShelf | undefined;
          if (to) {
            const id = await catalog!.saveShelf(to.id, to.name, to.bookIds);
            saved = { ...to, id };
            if (to.id === 0) onCreated?.(id);
          } else if (from) {
            await catalog!.deleteShelf(from.id);
          }
          setShelves(current => {
            const rest = current.filter(row => row.id !== from?.id);
            return saved ? [...rest, saved].sort((a, b) => a.id - b.id) : rest;
          });
          if (undo) notify('Action cancelled.');
          else
            notify(message, {
              hint: 'Undo bookshelf changes',
              perform: () => save(saved, from, true),
            });
        },
        'membership',
        'Couldn’t save the bookshelf. Check its name and try again.',
      );
    }
    return save(previous, next, false);
  }

  return {
    chosen: books.filter(book => book.inLibrary),
    removeBook: (book: CatalogBook) => changeMembership(book, false),
    busy: pending !== undefined,
    refreshing: pending === 'refresh',
    refresh,
    revision,
    shelves,
    changeShelf,
    editBooks,
    updateReading,
    notice,
    notify,
    status,
  };
}
