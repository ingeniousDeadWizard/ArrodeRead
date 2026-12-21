import { createAsyncStorage } from '@react-native-async-storage/async-storage';
import { location } from './location';
import { characterAt, positionFor, type Passage } from './passages';

export type Kind = 'bookmark' | 'quote' | 'highlight' | 'underline' | 'note';
export type Mark = {
  kind: Kind;
  id: string;
  position: string;
  note: string;
  quote: string;
  color: string;
  start: number;
};
export const readerStorage = createAsyncStorage('reader');
export const markKey = (id: string) => 'marks-' + id;
export const labels: Record<Kind, string> = {
  bookmark: 'Bookmark',
  quote: 'Quote',
  highlight: 'Highlight',
  underline: 'Underline',
  note: 'Note',
};

export function decodeMarks(raw?: string | null): Mark[] {
  const entries = JSON.parse(raw || '[]');
  if (!Array.isArray(entries)) throw new Error('Unreadable annotations');
  return entries.map(m => {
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
    return { ...m, kind };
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
    position: passage ? positionFor(passage.index, passage.start) : position,
    quote: passage?.text ?? '',
    start: passage?.start ?? 0,
    note: '',
    color: kind === 'highlight' ? '#F7DB77' : '',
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
