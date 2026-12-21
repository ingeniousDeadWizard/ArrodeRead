import type { BookSection } from '../documents/NativeBookCatalog';
import { location, readingProgress } from './location';

export type Page = {
  index: number;
  content?: BookSection;
  failedRatio?: number;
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

// Android's end-drag event reports finger velocity in dp per millisecond.
// At four screens per second a reader can outrun the ordinary page buffer.
export function pdfFling(velocity: number, viewport: number) {
  if (viewport <= 0 || Math.abs(velocity) * 250 < viewport) return undefined;
  return velocity < 0 ? 'forward' : 'backward';
}

// Swap one distant page for the incoming one in a single layout. Removing
// several pages above the reader separately can clamp Android's scroll offset
// before it anchors the visible page, moving the same content twice.
export function pdfPageToRelease(
  pages: Page[],
  plan: ReturnType<typeof windowPlan>,
) {
  if (pages.length < 10 || plan.load == null) return undefined;
  const first = pages[0].index;
  const last = pages[pages.length - 1].index;
  if (plan.load > last && plan.first > 0) return first;
  if (plan.load < first && plan.last < pages.length - 1) return last;
  return undefined;
}

// Keep the current block and enough content on both sides to scroll through
// short chapters. Request one neighbor at a time on the native reader queue.
export function windowPlan(
  pages: Page[],
  index: number,
  count: number,
  viewport: number,
  pdf?: { width: number; backwards: boolean; fast?: boolean },
) {
  const current = pages.findIndex(page => page.index === index);
  // A PDF image has known proportions as soon as the renderer returns.
  // Plan the next read without waiting for another Android layout pass.
  // Position tracking and restoration still use measured heights only.
  function height(page: Page) {
    if (page.height || !pdf || !page.content?.imageUri) return page.height;
    return pdf.width / (page.content.aspectRatio || 0.707);
  }
  // One tall PDF page can span several landscape screens. Keep full pages
  // ready as well as a screen buffer, favoring the direction of travel.
  function needsMore(distance: number, neighbors: number, backwards: boolean) {
    if (!pdf) return distance < viewport * (backwards ? 0.75 : 1.25);
    const leading = pdf.backwards === backwards;
    const screens = leading ? (pdf.fast ? 5.5 : 4) : 1.5;
    const minimum = leading ? (pdf.fast ? 4 : 3) : 2;
    // Limit speculative image work on unusually short pages, but always
    // fill the viewport so the reader can restore a saved position.
    if (neighbors >= (leading ? 6 : 3)) return distance < viewport;
    return neighbors < minimum || distance < viewport * screens;
  }
  let first = current;
  let last = current;
  let ahead = 0;
  let behind = 0;
  while (last < pages.length - 1 && needsMore(ahead, last - current, false)) {
    ahead += height(pages[++last]);
  }
  while (first > 0 && needsMore(behind, current - first, true)) {
    behind += height(pages[--first]);
  }
  const next =
    needsMore(ahead, last - current, false) && pages[last].index + 1 < count
      ? pages[last].index + 1
      : undefined;
  const previous =
    needsMore(behind, current - first, true) && pages[first].index > 0
      ? pages[first].index - 1
      : undefined;
  const preferred = pdf?.backwards ? previous : next;
  const other = pdf?.backwards ? next : previous;
  // Avoid adding pages behind a fling, especially above the viewport
  // where inserting a view makes Android correct the scroll offset.
  const load = pdf?.fast ? preferred : preferred ?? other;
  return { first, last, load };
}
