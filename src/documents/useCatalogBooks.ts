import { useCallback, useEffect, useRef, useState } from 'react';
import type { Format } from './formats';
import catalog, { type CatalogBook, type Spec } from './NativeBookCatalog';

// Called only after Android has granted discovery access. Older development
// builds can scan the default formats through documents(true).
export async function scanDocuments(storage: Spec, discovery: Format[]) {
  if (typeof storage.scanFormats !== 'function') return storage.documents(true);
  await storage.scanFormats(discovery);
  return storage.documents(false);
}

export function useCatalogBooks(paused = false) {
  const [books, setBooks] = useState<CatalogBook[]>([]);
  const [revision, restart] = useState(0);
  const queue = useRef(new Set<string>());
  const visible = useRef<string[]>([]);

  const replaceBooks = useCallback((rows: CatalogBook[]) => {
    setBooks(rows);
    queue.current = new Set(
      rows
        .filter(book => book.available && book.needsMetadata)
        .map(book => book.id),
    );
    restart(value => value + 1);
  }, []);

  const onViewableItemsChanged = useCallback(
    ({ viewableItems }: { viewableItems: Array<{ item: CatalogBook }> }) => {
      visible.current = viewableItems.map(({ item }) => item.id);
    },
    [],
  );

  useEffect(() => {
    const storage = catalog;
    // Metadata shares Android's serial reader queue with page requests.
    // Keep remaining work for when the reader closes.
    const pending = queue.current;
    if (paused || !pending.size || typeof storage?.readMetadata !== 'function')
      return;
    let cancelled = false;

    const load = async () => {
      while (!cancelled && pending.size) {
        // Check the viewport between reads so fast scrolling can't build up work.
        const id =
          visible.current.find(key => pending.has(key)) ??
          pending.values().next().value;
        if (id === undefined) break;
        try {
          const details = await storage.readMetadata(id);
          if (cancelled) return;
          // Membership may have changed while Android was reading the book.
          setBooks(current =>
            current.map(book =>
              book.id === id
                ? { ...book, ...details, needsMetadata: false }
                : book,
            ),
          );
        } catch {
          // Keep the filename and try again on the next catalog load.
        }
        if (!cancelled) pending.delete(id);
      }
    };

    const frame = requestAnimationFrame(load);
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
    };
  }, [revision, paused]);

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
    [],
  );

  return {
    books,
    revision,
    setBooks,
    updateReading,
    replaceBooks,
    onViewableItemsChanged,
  };
}
