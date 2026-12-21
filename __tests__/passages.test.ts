import {
  characterAt,
  findMatches,
  lineAt,
  positionFor,
  textRuns,
} from '../src/reader/passages';

test('a saved character can be found on a new line after reflow', () => {
  const old = [
    { start: 0, y: 0 },
    { start: 31, y: 30 },
  ];
  const revised = [
    { start: 0, y: 0 },
    { start: 21, y: 40 },
    { start: 42, y: 80 },
  ];
  const at = lineAt(old, 39, 'y')!;
  expect(
    lineAt(revised, characterAt(positionFor(7, at.start))!, 'start')?.y,
  ).toBe(40);
  expect(characterAt('3:0.54:flow')).toBeUndefined();
});

test('styles, highlights and links can overlap without duplicating words', () => {
  const text = 'The chapter\nSecond';
  const rows = textRuns(text, [
    { start: 2, end: 8, kind: 'bold' },
    { start: 4, end: 11, kind: 'link' },
    { start: 6, end: 15, kind: 'highlight' },
  ]);
  expect(rows.map(r => r.runs.map(s => s.text).join('')).join('\n')).toBe(text);
  expect(rows[0].runs.some(s => s.styles.length === 3)).toBe(true);
  expect(rows[1].runs[0].styles[0].kind).toBe('highlight');
});

test('adjacent EPUB illustrations keep their positions between words', () => {
  const rows = textRuns('A\uFFFC\uFFFCB', [
    { kind: 'image', start: 1, end: 2, value: 'first' },
    { kind: 'image', start: 2, end: 3, value: 'second' },
  ]);
  expect(
    rows.map(row => row.runs[0].styles[0]?.value ?? row.runs[0].text),
  ).toEqual(['A', 'first', 'second', 'B']);
});

test('FB2 separates a subtitle and pictures without shifting body offsets', () => {
  const rows = textRuns('* * *Our story', [
    { kind: 'image', start: 0, end: 0, value: 'cover' },
    { kind: 'subtitle', start: 0, end: 5 },
    { kind: 'bold', start: 5, end: 14 },
    { kind: 'image', start: 9, end: 9, value: 'picture' },
    { kind: 'image', start: 9, end: 9, value: 'diagram' },
    { kind: 'image', start: 14, end: 14, value: 'last' },
  ]);
  expect(
    rows.map(row => [
      row.start,
      row.runs[0].text || row.runs[0].styles[0].value,
    ]),
  ).toEqual([
    [0, 'cover'],
    [0, '* * *'],
    [5, 'Our '],
    [9, 'picture'],
    [9, 'diagram'],
    [9, 'story'],
    [14, 'last'],
  ]);
  expect(rows[5].runs[0].styles.map(s => s.kind)).toEqual(['bold']);
  expect(characterAt(positionFor(0, -15))).toBe(-15);
});

test('literal search supports punctuation, case and bounded results', () => {
  const matches = findMatches('Test [a]+ [A]+', '[A]+', 3, 1);
  expect(matches).toHaveLength(1);
  expect(matches[0]).toMatchObject({ index: 3, start: 5 });
  expect(findMatches('hello', '', 0, 10)).toEqual([]);
});
