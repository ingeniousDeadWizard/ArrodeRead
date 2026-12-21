import { useEffect, useState } from 'react';
import catalog, {
  type CatalogBook,
  type CustomShelf,
} from '../documents/NativeBookCatalog';
import { useCatalogActions } from '../documents/useCatalogActions';
import { useCatalogBooks } from '../documents/useCatalogBooks';

export function useLibrary(reading = false) {
  const { books, setBooks, replaceBooks, updateReading } =
    useCatalogBooks(reading);
  const { notice, changeMembership, pending, notify, run, editBooks } =
    useCatalogActions(setBooks);
  const [shelves, setShelves] = useState<CustomShelf[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>(
    catalog ? 'loading' : 'ready',
  );

  useEffect(() => {
    if (!catalog) return;
    let active = true;
    Promise.all([catalog.documents(false), catalog.shelves?.() ?? []])
      .then(([rows, savedShelves]) => {
        if (!active) return;
        replaceBooks(rows.filter(book => book.inLibrary));
        setShelves(savedShelves);
        setStatus('ready');
      })
      .catch(() => {
        if (active) setStatus('error');
      });
    return () => {
      active = false;
    };
  }, [replaceBooks]);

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
    removing: pending === 'membership',
    shelves,
    changeShelf,
    editBooks,
    updateReading,
    notice,
    notify,
    status,
  };
}
