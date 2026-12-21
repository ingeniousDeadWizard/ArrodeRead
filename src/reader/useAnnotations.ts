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
import { location } from './location';
import type { Passage, Selection } from './passages';

export function useAnnotations(
  id: string,
  pdf: boolean,
  point: RefObject<{ position: string }>,
  store: ReturnType<typeof useReaderPreferences>,
  edit: (mark?: Mark, passage?: Passage) => void,
) {
  const { notice, notify } = useNotice();
  const { marks, saveMarks } = store;
  const [selection, setSelection] = useState<Selection>();
  const dismiss = useCallback(() => {
    setSelection(undefined);
    device?.dismissSelection?.();
  }, []);
  const [current, setCurrent] = useState<Mark>();
  const pinned = useRef(new Map<number, Mark[]>());
  const activeBookmark = useRef<Mark | undefined>(undefined);
  const refresh = useCallback(
    (position: string) => {
      if (!pinned.current.size && !activeBookmark.current) return;
      const entry = pinned.current
        .get(location(position).index)
        ?.find(m => atBookmark(m, position, pdf));
      if (activeBookmark.current === entry) return;
      activeBookmark.current = entry;
      setCurrent(entry);
    },
    [pdf],
  );
  useEffect(() => {
    const groups = new Map<number, Mark[]>();
    for (const mark of marks) {
      if (mark.kind !== 'bookmark') continue;
      const { index } = location(mark.position);
      const group = groups.get(index) ?? [];
      group.push(mark);
      groups.set(index, group);
    }
    pinned.current = groups;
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
  const apply = useCallback(
    async (event: Passage, action: string, color?: string) => {
      const { text } = event;
      dismiss();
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
            const kind = action === 'Underline' ? 'underline' : 'quote';
            const entry = createMark(kind, '', event);
            if (color) entry.color = color;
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
    },
    [dismiss, edit, marks, saveMarks, notify],
  );
  useEffect(() => {
    if (!device?.onSelection) return;
    function select(event: SelectionAction) {
      if (event.bookId !== id) return;
      if (event.action === 'Dismiss') {
        setSelection(previous => (previous?.boxes ? previous : undefined));
      } else if (event.text.trim()) {
        // A selection starting before the first printed word can include
        // the visual first-line indent. Exclude it from saved quotes.
        if (event.text.startsWith('\u2003'))
          event = {
            ...event,
            text: event.text.slice(1),
            start: event.start + 1,
          };
        if (event.action === 'Select') setSelection(event);
        else return apply(event, event.action);
      }
    }
    const sub = device.onSelection(select);
    return () => sub.remove();
  }, [id, apply]);
  return {
    current,
    refresh,
    toggle,
    notice,
    notify,
    selection,
    setSelection,
    dismiss,
    apply,
  };
}
