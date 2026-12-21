import type { BookSpan } from '../documents/NativeBookCatalog';

export type Box = [number, number, number, number];
export type Passage = {
  index: number;
  start: number;
  text: string;
  boxes?: Box[];
};
export type Selection = Passage & { anchor: number; bottom?: number };
export type Line = { start: number; y: number; image?: boolean };
export type TextRun = { from: number; text: string; styles: BookSpan[] };

export function positionFor(index: number, start = 0) {
  return `${index}:0:flow:${start}`;
}

export function characterAt(position: string) {
  const start = Number(position.split(':')[3]);
  // An FB2 annotation precedes body character zero. Keep body coordinates
  // unchanged for existing highlights, saved positions and search results.
  return Number.isSafeInteger(start) ? start : undefined;
}

export function lineAt(lines: Line[], value: number, by: 'y' | 'start') {
  let low = 0,
    high = lines.length;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (lines[middle][by] <= value) low = middle + 1;
    else high = middle;
  }
  return lines[low - 1];
}

export function splitParagraphs(text: string) {
  const parts: { start: number; end: number }[] = [];
  // Limit single text layouts even for TXT files with no line breaks.
  // Android's HTML parser uses a replacement character for each image.
  // Keep illustrations in reading order, including adjacent images.
  for (const match of text.matchAll(/\uFFFC|[^\r\n\uFFFC]+/g)) {
    let start = match.index!;
    const end = start + match[0].length;
    while (start < end) {
      let stop = Math.min(end, start + 4000);
      if (stop < end) {
        const space = text.lastIndexOf(' ', stop);
        if (space > start + 2000) stop = space + 1;
        if (/[\uD800-\uDBFF]/.test(text[stop - 1])) stop--;
      }
      parts.push({ start, end: stop });
      start = stop;
    }
  }
  return parts;
}

// FB2 images occupy no text characters, and a subtitle can touch the next
// paragraph in the stored text. Split the layout without editing the text.
function layoutParts(
  text: string,
  spans: BookSpan[],
): {
  start: number;
  end: number;
  picture?: BookSpan;
}[] {
  const points = new Set<number>();
  const pictures: BookSpan[] = [];
  for (const span of spans) {
    if (span.kind === 'subtitle') {
      points.add(span.start);
      points.add(span.end);
    } else if (span.kind === 'image' && span.start === span.end && span.value) {
      points.add(span.start);
      pictures.push(span);
    }
  }
  const parts = splitParagraphs(text);
  if (!points.size) return parts;
  const breaks = [...points].sort((a, b) => a - b);
  const result: { start: number; end: number; picture?: BookSpan }[] = [];
  let cursor = 0;
  for (const part of parts) {
    let start = part.start;
    while (breaks[cursor] < part.end) {
      const cut = breaks[cursor++];
      if (cut > start) {
        result.push({ start, end: cut });
        start = cut;
      }
    }
    result.push({ start, end: part.end });
  }
  for (const picture of pictures)
    result.push({ start: picture.start, end: picture.end, picture });
  return result.sort((a, b) => a.start - b.start || a.end - b.end);
}

// Split at style boundaries so a highlight can overlap a link or bold phrase.
export function textRuns(text: string, spans: BookSpan[]) {
  const ordered = spans
    .filter(s => s.start >= 0 && s.end > s.start && s.end <= text.length)
    .sort((a, b) => a.start - b.start);
  let active: BookSpan[] = [];
  let cursor = 0;
  return layoutParts(text, spans).map(part => {
    const { start, end } = part;
    if (part.picture)
      return {
        start,
        end,
        runs: [{ from: start, text: '', styles: [part.picture] }],
      };
    active = active.filter(s => s.end > start);
    while (cursor < ordered.length && ordered[cursor].start < end) {
      const range = ordered[cursor++];
      if (range.end > start) active.push(range);
    }
    const edges = new Set([start, end]);
    for (const span of active) {
      edges.add(Math.max(start, span.start));
      edges.add(Math.min(end, span.end));
    }
    const sorted = [...edges].sort((a, b) => a - b);
    const runs: TextRun[] = sorted.slice(0, -1).map((from, i) => ({
      from,
      text: text.slice(from, sorted[i + 1]),
      styles: active.filter(s => s.start <= from && s.end > from),
    }));
    return { start, end, runs };
  });
}

export function findMatches(
  text: string,
  query: string,
  index: number,
  limit: number,
) {
  const matches: Passage[] = [];
  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (!escaped || limit <= 0) return matches;
  for (const match of text.matchAll(new RegExp(escaped, 'giu'))) {
    const start = match.index!;
    matches.push({
      index,
      start,
      text: text
        .slice(Math.max(0, start - 32), start + query.length + 48)
        .replace(/\s+/g, ' '),
    });
    if (matches.length === limit) break;
  }
  return matches;
}
