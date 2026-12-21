import { useCallback, useEffect, useRef, useState } from 'react';
import catalog, { type CatalogBook } from './NativeBookCatalog';

export function useCatalogBooks() {
  const [books, setBooks] = useState<CatalogBook[]>([]);
  const [queue, setQueue] = useState<string[]>([]);
  const visible = useRef<string[]>([]);

  const replaceBooks = useCallback((rows: CatalogBook[]) => {
    setBooks(rows);
    setQueue(
      rows
        .filter(book => book.available && book.needsMetadata)
        .map(book => book.id),
    );
  }, []);

  const onViewableItemsChanged = useCallback(
    ({ viewableItems }: { viewableItems: Array<{ item: CatalogBook }> }) => {
      visible.current = viewableItems.map(({ item }) => item.id);
    },
    [],
  );

  useEffect(() => {
    const storage = catalog;
    if (!queue.length || typeof storage?.readMetadata !== 'function') return;
    let cancelled = false;

    const load = async () => {
      const pending = new Set(queue);
      while (!cancelled && pending.size) {
        // Check the viewport between reads so fast scrolling can't build up work.
        const id =
          visible.current.find(key => pending.has(key)) ??
          pending.values().next().value;
        if (id === undefined) break;
        pending.delete(id);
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
      }
    };

    const frame = requestAnimationFrame(load);
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
    };
  }, [queue]);

  return { books, setBooks, replaceBooks, onViewableItemsChanged };
}
