import { Pagination } from '../src/reader/pagination';
import {
  bookmarkAt,
  pdfFling,
  pdfPageToRelease,
  restoreY,
  windowPlan,
} from '../src/reader/flow';

const pages = [
  { index: 2, height: 1200 },
  { index: 3, height: 600 },
  { index: 4, height: 1400 },
];

test('old bookmarks use scrollable distance and new ones restore across boundaries', () => {
  expect(restoreY(pages, '2:0.5', 600)).toBe(300);
  expect(restoreY(pages, '2:0.5:flow', 600)).toBe(600);
  for (const y of [0, 1000, 1200, 1500, 1800, 2400, 2600]) {
    const saved = bookmarkAt(pages, 5, y, 600);
    expect(restoreY(pages, saved.position, 600)).toBeCloseTo(y, 2);
  }
  expect(bookmarkAt(pages, 5, 2600, 600).progress).toBe(1);
  expect(bookmarkAt(pages, 6, 2600, 600).progress).toBeLessThan(1);
});

test('short chapters load until they fill the viewport and previous content loads on resume', () => {
  expect(windowPlan([{ index: 0, height: 100 }], 0, 5, 600).load).toBe(1);
  expect(windowPlan(pages.slice(0, 2), 2, 5, 600).load).toBe(4);
  expect(windowPlan(pages, 2, 5, 600).load).toBe(1);
  expect(windowPlan(pages, 4, 5, 600).load).toBeUndefined();
});

test('the rendered window stays bounded in either direction for a large book', () => {
  const large = Array.from({ length: 90 }, (_, index) => ({
    index,
    height: 1000,
  }));
  expect(windowPlan(large, 45, 10000, 600)).toEqual({
    first: 44,
    last: 46,
    load: undefined,
  });
  expect(windowPlan(large, 89, 10000, 600).load).toBe(90);
  expect(windowPlan(large.slice(30), 30, 10000, 600).load).toBe(29);
});

test('PDF prefetch follows direction and can plan from unmeasured image dimensions', () => {
  const image = { count: 100, aspectRatio: 0.5, imageUri: 'file:///page.jpg' };
  const current = { index: 8, height: 800, content: image };
  const forward = { width: 400, backwards: false };
  const reverse = { width: 400, backwards: true };
  expect(windowPlan([current], 8, 100, 600, forward).load).toBe(9);
  expect(windowPlan([current], 8, 100, 600, reverse).load).toBe(7);
  const rows = [
    current,
    { ...current, index: 9 },
    { ...current, index: 10 },
    { index: 11, height: 0, content: image },
  ];
  expect(windowPlan(rows, 8, 100, 600, forward).load).toBe(7);
  expect(rows[3].height).toBe(0);
  expect(windowPlan(rows, 8, 100, 600, { ...forward, width: 200 }).load).toBe(
    12,
  );
});

test('a PDF fling has multiple pages ready even when each spans several screens', () => {
  const rows = Array.from({ length: 11 }, (_, index) => ({
    index,
    height: 1200,
  }));
  const forward = { width: 800, backwards: false };
  const reverse = { ...forward, backwards: true };
  expect(windowPlan(rows, 5, 40, 360, forward)).toEqual({
    first: 3,
    last: 8,
    load: undefined,
  });
  expect(windowPlan(rows, 5, 40, 360, reverse)).toEqual({
    first: 2,
    last: 7,
    load: undefined,
  });
  expect(windowPlan(rows.slice(3, 8), 5, 40, 360, forward).load).toBe(8);
  expect(windowPlan(rows.slice(3, 8), 5, 40, 360, reverse).load).toBe(2);
});

test('short PDF pages fill the screen without preloading the entire book', () => {
  const rows = Array.from({ length: 100 }, (_, index) => ({
    index,
    height: 150,
  }));
  const forward = { width: 400, backwards: false };
  expect(windowPlan(rows, 50, 100, 600, forward)).toEqual({
    first: 46,
    last: 56,
    load: undefined,
  });
});

test('fast PDF swipes prioritize the new direction before crossing a page boundary', () => {
  expect(pdfFling(0, 800)).toBeUndefined();
  expect(pdfFling(-2, 800)).toBeUndefined();
  expect(pdfFling(-4, 800)).toBe('forward');
  expect(pdfFling(4, 800)).toBe('backward');
  const rows = Array.from({ length: 7 }, (_, i) => ({
    index: i + 1,
    height: 1200,
  }));
  const fast = { width: 800, backwards: false, fast: true };
  expect(windowPlan(rows, 4, 50, 360, fast).load).toBe(8);
  expect(windowPlan(rows, 4, 50, 360, { ...fast, backwards: true }).load).toBe(
    0,
  );
  // No work in the wrong direction while a fling is still active.
  expect(windowPlan(rows.slice(2), 3, 50, 360, fast).load).toBeUndefined();
  expect(
    windowPlan(rows.slice(2), 3, 50, 360, { ...fast, fast: false }).load,
  ).toBe(2);
});

test('fast PDF reversals release only the far edge of the window', () => {
  const rows = Array.from({ length: 10 }, (_, i) => ({
    index: 10 + i,
    height: 1200,
  }));
  const forward = { width: 400, backwards: false, fast: true };
  const next = windowPlan(rows, 18, 100, 600, forward);
  expect(next.load).toBe(20);
  expect(pdfPageToRelease(rows, next)).toBe(10);
  const previous = windowPlan(rows, 11, 100, 600, {
    ...forward,
    backwards: true,
  });
  expect(previous.load).toBe(9);
  expect(pdfPageToRelease(rows, previous)).toBe(19);
  const idle = windowPlan(rows, 14, 100, 600, forward);
  expect(pdfPageToRelease(rows, idle)).toBeUndefined();
});

test('short PDF pages needed to fill the viewport stay mounted', () => {
  const rows = Array.from({ length: 10 }, (_, index) => ({
    index,
    height: 100,
  }));
  const plan = windowPlan(rows, 5, 100, 600, {
    width: 400,
    backwards: false,
    fast: true,
  });
  expect(plan.load).toBe(10);
  expect(pdfPageToRelease(rows, plan)).toBeUndefined();
});

test('the final fling uses Android content height even if the measured rows round differently', () => {
  expect(bookmarkAt(pages, 5, 2595, 600, 3195).progress).toBe(1);
  expect(bookmarkAt(pages, 6, 2595, 600, 3195).progress).toBeLessThan(1);
  expect(bookmarkAt(pages, 5, 2500, 600, 3195).progress).toBeLessThan(1);
});

test('virtual pages use screen height and measured chapter heights and update after reflow', () => {
  const pagination = new Pagination(2, false);
  pagination.measure(0, 1200, 600);
  expect(pagination.at('0:0.5:flow')).toEqual({
    page: 2,
    total: 4,
    estimated: true,
  });
  pagination.measure(1, 1800, 600);
  expect(pagination.at('1:0:flow')).toEqual({
    page: 3,
    total: 5,
    estimated: false,
  });
  expect(pagination.at(pagination.position(4)).page).toBe(4);
  expect(pagination.progress('1:0:flow', 0.5)).toBeCloseTo(0.4);
  expect(pagination.seek(0.4)).toBe('1:0.000000:flow');
  pagination.measure(0, 1800, 600);
  expect(pagination.at('1:0:flow').total).toBe(6);
  expect(pagination.at('1:0.95:flow', true).page).toBe(6);
  const pdf = new Pagination(11, true);
  pdf.measure(2, 4000, 600);
  expect(pdf.at('2:0.9:flow')).toEqual({
    page: 3,
    total: 11,
    estimated: false,
  });
});
