import { shelfColumns } from '../src/library/Bookshelf';

test('shelves adjust to the available width and larger text', () => {
  expect(shelfColumns(320, 1)).toBe(2);
  expect(shelfColumns(384, 1)).toBe(2);
  expect(shelfColumns(384, 1.5)).toBe(1);
  expect(shelfColumns(600, 1)).toBe(3);
  expect(shelfColumns(1280, 1)).toBe(5);
});
