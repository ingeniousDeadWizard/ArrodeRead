import { Pagination } from '../src/reader/pagination';
import { bookmarkAt, restoreY, windowPlan } from '../src/reader/flow';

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
