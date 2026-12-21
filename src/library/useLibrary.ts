import { useCallback, useEffect, useState } from 'react';
import catalog, {
  type BookChange,
  type CatalogBook,
  type CustomShelf,
} from '../documents/NativeBookCatalog';
import { useCatalogActions } from '../documents/useCatalogActions';
import { useCatalogBooks } from '../documents/useCatalogBooks';
import { bookChange } from './collections';

export function useLibrary() {
  const { books, setBooks, replaceBooks } = useCatalogBooks();
  const { notice, changeMembership, pending, notify, run } =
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

  function editBooks(
    targets: CatalogBook[],
    patch: Partial<Omit<BookChange, 'id'>>,
    message: string,
  ) {
    const before = targets.map(bookChange);
    const after = before.map(book => ({ ...book, ...patch }));
    function save(undo: boolean) {
      return run(
        async () => {
          const changes = undo ? before : after;
          await catalog!.updateBooks(changes);
          const updates = new Map(changes.map(book => [book.id, book]));
          setBooks(current =>
            current.map(book => {
              const change = updates.get(book.id);
              return change ? { ...book, ...change } : book;
            }),
          );
          if (undo) notify('Action cancelled.');
          else
            notify(message, {
              hint: 'Undo book changes',
              perform: () => save(true),
            });
        },
        'membership',
        'Couldn’t save book changes. Try again.',
      );
    }
    return save(false);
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

  const updateReading = useCallback(
    (
      id: string,
      position: string,
      progress: number,
      seconds: number,
      openedAt: number,
    ) => {
      setBooks(current =>
        current.map(book =>
          book.id !== id
            ? book
            : {
                ...book,
                position,
                progress,
                openedAt,
                readSeconds: (book.readSeconds ?? 0) + seconds,
                readingStatus:
                  book.readingStatus === 'finished' ? 'finished' : 'reading',
              },
        ),
      );
    },
    [setBooks],
  );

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
