import { createAsyncStorage } from '@react-native-async-storage/async-storage';
import { location } from './location';
import { characterAt, positionFor, type Box, type Passage } from './passages';

export type Kind = 'bookmark' | 'quote' | 'underline' | 'note';
export type Mark = {
  kind: Kind;
  boxes?: Box[];
  id: string;
  position: string;
  note: string;
  quote: string;
  color: string;
  start: number;
};
export const shades = [
  ['Yellow', '#F7DB77'],
  ['Mint', '#99DEC2'],
  ['Rose', '#F9B6C7'],
  ['Blue', '#A9D5FF'],
  ['Lavender', '#C9B6FF'],
];
export const readerStorage = createAsyncStorage('reader');
export const markKey = (id: string) => 'marks-' + id;
export const labels: Record<Kind, string> = {
  bookmark: 'Bookmark',
  quote: 'Quote',
  underline: 'Underline',
  note: 'Note',
};

export function decodeMarks(raw?: string | null): Mark[] {
  const entries = JSON.parse(raw || '[]');
  if (!Array.isArray(entries)) throw new Error('Unreadable annotations');
  const records: Mark[] = entries.map(m => {
    if (
      !m ||
      typeof m.id !== 'string' ||
      typeof m.position !== 'string' ||
      typeof m.note !== 'string' ||
      typeof m.quote !== 'string' ||
      !Number.isInteger(m.start)
    )
      throw new Error('Unreadable annotation');
    // Older saved excerpts were also displayed as highlights. Retain that
    // appearance and include them in Quotes without duplicating records.
    const kind = Object.prototype.hasOwnProperty.call(labels, m.kind)
      ? m.kind
      : m.quote
      ? 'quote'
      : 'bookmark';
    return {
      ...m,
      kind,
      color: kind === 'quote' ? m.color || shades[0][1] : m.color || '',
    };
  });
  // An older reader could save the same selection once as each kind.
  // Merge exact pairs only when neither note would be lost.
  const seen = new Map<string, Mark>();
  return records.filter((mark, i) => {
    if (mark.kind !== 'quote') return true;
    const key = JSON.stringify([
      mark.position,
      mark.quote,
      mark.boxes,
      mark.note,
    ]);
    const existing = seen.get(key);
    if (!existing) seen.set(key, mark);
    else if (entries[i].kind === 'highlight') existing.color = mark.color;
    return !existing;
  });
}

export function createMark(
  kind: Kind,
  position: string,
  passage?: Passage,
): Mark {
  return {
    kind,
    id: String(Date.now()),
    boxes: passage?.boxes,
    position: passage?.boxes?.length
      ? `${passage.index}:${Math.max(0, passage.boxes[0][1] - 0.12).toFixed(
          6,
        )}:flow:${passage.start}`
      : passage
      ? positionFor(passage.index, passage.start)
      : position,
    quote: passage?.text ?? '',
    start: passage?.start ?? 0,
    note: '',
    color: kind === 'quote' ? shades[0][1] : '',
  };
}

export function atBookmark(mark: Mark, position: string, pdf: boolean) {
  if (mark.kind !== 'bookmark') return false;
  const a = location(mark.position),
    b = location(position);
  if (a.index !== b.index) return false;
  if (pdf) return true;
  const first = characterAt(mark.position),
    second = characterAt(position);
  if (first != null && second != null) return first === second;
  return Math.abs(a.offset - b.offset) < 0.002;
}

export async function writeMarks(bookId: string, marks: Mark[]) {
  await readerStorage.setMany({ [markKey(bookId)]: JSON.stringify(marks) });
}
