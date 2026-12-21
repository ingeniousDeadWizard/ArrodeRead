import {
  useCallback,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react';
import { useNotice } from '../components/useNotice';
import catalog, { type CatalogBook } from './NativeBookCatalog';

const libraryMessages = {
  alreadyAdded: 'This book is already in your Library.',
  notInLibrary: 'This book isn’t in your Library.',
  added: 'Book added to Library.',
  removed: 'Book removed from Library. Original file unchanged.',
  undone: 'Action cancelled.',
  addFailed: 'Couldn’t add the book to Library. Try again.',
  removeFailed: 'Couldn’t remove the book from Library. Try again.',
};

type Operation = 'update' | 'refresh' | 'membership';

export function useCatalogActions(
  setBooks: Dispatch<SetStateAction<CatalogBook[]>>,
) {
  const [pending, setPending] = useState<Operation>();
  const { notice, notify } = useNotice();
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

  const changeMembership = useCallback(
    ({ id, title, inLibrary }: CatalogBook, selected: boolean) => {
      if (working.current) return;
      if (selected === inLibrary) {
        notify(
          selected
            ? libraryMessages.alreadyAdded
            : libraryMessages.notInLibrary,
        );
        return;
      }

      function save(member: boolean) {
        return run(
          async () => {
            if (!catalog) return;
            await catalog.setInLibrary(id, member);
            // Preserve the original ordering and any metadata loaded mid-save.
            setBooks(current =>
              current.map(item =>
                item.id === id ? { ...item, inLibrary: member } : item,
              ),
            );
            if (member === inLibrary) {
              notify(libraryMessages.undone);
              return;
            }
            notify(member ? libraryMessages.added : libraryMessages.removed, {
              hint: member
                ? `Remove ${title} from Library`
                : `Restore ${title} to Library`,
              perform: () => save(inLibrary),
            });
          },
          'membership',
          member ? libraryMessages.addFailed : libraryMessages.removeFailed,
        );
      }
      return save(selected);
    },
    [notify, run, setBooks],
  );

  return { notice, notify, pending, changeMembership, run };
}
