import {
  useEffect,
  useCallback,
  useRef,
  useState,
  type RefObject,
} from 'react';
import { Linking, Share } from 'react-native';
import { useNotice } from '../components/useNotice';
import device, { type SelectionAction } from './NativeReaderDevice';
import { atBookmark, createMark, labels, type Mark } from './marks';
import type { useReaderPreferences } from './preferences';
import type { Passage } from './passages';

export function useAnnotations(
  id: string,
  pdf: boolean,
  point: RefObject<{ position: string }>,
  store: ReturnType<typeof useReaderPreferences>,
  edit: (mark?: Mark, passage?: Passage) => void,
) {
  const { notice, notify } = useNotice();
  const { marks, saveMarks } = store;
  const [current, setCurrent] = useState<Mark>();
  const pinned = useRef<Mark[]>([]);
  const refresh = useCallback(
    (position: string) => {
      const entry = pinned.current.find(m => atBookmark(m, position, pdf));
      setCurrent(previous => (previous === entry ? previous : entry));
    },
    [pdf],
  );
  useEffect(() => {
    pinned.current = marks.filter(m => m.kind === 'bookmark');
    refresh(point.current.position);
  }, [marks, refresh, point]);
  async function toggle(position: string) {
    const existing = marks.find(m => atBookmark(m, position, pdf));
    const entry = existing ?? createMark('bookmark', position);
    const next = existing
      ? marks.filter(m => m.id !== entry.id)
      : [entry, ...marks];
    if (!(await saveMarks(next))) return;
    if (!existing) notify('Bookmark added.');
    else
      notify('Bookmark removed.', {
        hint: 'Restore bookmark',
        perform: async () => {
          if (await saveMarks(marks)) notify('Action cancelled.');
        },
      });
  }
  useEffect(() => {
    if (!device?.onSelection) return;
    async function select(event: SelectionAction) {
      if (event.bookId !== id || !event.text.trim()) return;
      const { action, text } = event;
      try {
        switch (action) {
          case 'Copy':
            await device!.copy(text);
            notify('Copied.');
            return;
          case 'Translate':
            await device!.translate(text);
            return;
          case 'Dictionary':
            await device!.lookup(text);
            return;
          case 'Share':
            await Share.share({ message: text });
            return;
          case 'Web search':
            await Linking.openURL(
              'https://www.google.com/search?q=' + encodeURIComponent(text),
            );
            return;
          case 'Add note':
            edit(undefined, event);
            return;
          case 'Highlight':
          case 'Underline':
          case 'Quote': {
            const kind =
              action === 'Highlight'
                ? 'highlight'
                : action === 'Underline'
                ? 'underline'
                : 'quote';
            const entry = createMark(kind, '', event);
            if (
              marks.some(
                m =>
                  m.position === entry.position &&
                  m.kind === kind &&
                  m.quote === text,
              )
            ) {
              notify(labels[kind] + ' already saved.');
              return;
            }
            if (await saveMarks([entry, ...marks])) {
              notify(labels[kind] + ' saved.', {
                hint: 'Undo ' + kind,
                perform: async () => {
                  if (await saveMarks(marks)) notify('Action cancelled.');
                },
              });
            }
          }
        }
      } catch {
        notify(
          action === 'Translate'
            ? 'Google Translate or another translator is needed.'
            : action + ' unavailable.',
        );
      }
    }
    const sub = device.onSelection(select);
    return () => sub.remove();
  }, [id, edit, marks, saveMarks, notify]);
  return { current, refresh, toggle, notice, notify };
}
