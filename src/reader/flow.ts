import type { BookSection } from '../documents/NativeBookCatalog';
import { location, readingProgress } from './location';

export type Page = {
  index: number;
  content?: BookSection;
  height: number;
};

export type Bookmark = {
  position: string;
  progress: number;
};

// Old bookmarks measured travel inside a single page. The continuous reader
// can also stop with the last lines of one page at the top of the screen.
export function restoreY(pages: Page[], position: string, viewport: number) {
  const { index, offset } = location(position);
  let y = 0;
  for (const page of pages) {
    if (page.index === index) {
      const distance =
        position.split(':')[2] === 'flow'
          ? page.height
          : Math.max(0, page.height - viewport);
      return y + distance * offset;
    }
    y += page.height;
  }
  return 0;
}

export function bookmarkAt(
  pages: Page[],
  count: number,
  y: number,
  viewport: number,
  contentHeight?: number,
) {
  const total = pages.reduce((sum, page) => sum + page.height, 0);
  const atEnd =
    pages[pages.length - 1].index === count - 1 &&
    y + viewport >=
      (contentHeight && contentHeight > 0 ? contentHeight : total) - 2;
  let local = Math.max(0, y);
  for (const page of pages) {
    if (local < page.height || page === pages[pages.length - 1]) {
      const offset = Math.min(1, local / page.height);
      return {
        index: page.index,
        position: `${page.index}:${offset.toFixed(6)}:flow`,
        progress: atEnd ? 1 : readingProgress(page.index, count, offset, true),
      };
    }
    local -= page.height;
  }
  throw new Error('No measured pages');
}

// Keep the current block and enough content on both sides to scroll through
// short chapters. Request one neighbor at a time on the native reader queue.
export function windowPlan(
  pages: Page[],
  index: number,
  count: number,
  viewport: number,
) {
  const current = pages.findIndex(page => page.index === index);
  let first = current;
  let last = current;
  let ahead = 0;
  let behind = 0;
  while (last < pages.length - 1 && ahead < viewport * 1.25) {
    ahead += pages[++last].height;
  }
  while (first > 0 && behind < viewport * 0.75) {
    behind += pages[--first].height;
  }
  let load: number | undefined;
  if (ahead < viewport * 1.25 && pages[last].index + 1 < count) {
    load = pages[last].index + 1;
  } else if (behind < viewport * 0.75 && pages[first].index > 0) {
    load = pages[first].index - 1;
  }
  return { first, last, load };
}
