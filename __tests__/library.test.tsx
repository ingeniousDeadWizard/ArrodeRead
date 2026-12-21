import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { Image, StyleSheet, TextInput, Text } from 'react-native';
import App from '../App';
import { AppIcon } from '../src/components/AppIcon';
import { themes } from '../src/theme/themes';
import catalog, { type CatalogBook } from '../src/documents/NativeBookCatalog';

jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);
jest.mock('@react-native-async-storage/async-storage', () => ({
  createAsyncStorage: () => ({
    getMany: async () => ({ themeId: 'mono' }),
    setMany: async () => undefined,
  }),
}));
jest.mock('../src/documents/NativeBookCatalog', () => ({
  documents: jest.fn(),
  shelves: jest.fn(),
  updateBooks: jest.fn(),
  saveShelf: jest.fn(),
  deleteShelf: jest.fn(),
  readSection: jest.fn(),
  readText: jest.fn(),
  saveReading: jest.fn(),
}));
jest.mock('../src/library/importBook', () => ({ importBook: jest.fn() }));

const native = jest.mocked(catalog!);
const north: CatalogBook = {
  id: '1',
  title: 'North',
  format: 'EPUB',
  author: 'Zed',
  inLibrary: true,
  available: true,
  uri: 'file:///north',
  coverUri: 'file:///north-cover.jpg',
};
const south: CatalogBook = {
  ...north,
  id: '2',
  title: 'South',
  author: 'Amy',
  format: 'PDF',
  uri: 'file:///south',
  coverUri: undefined,
};
let app: ReactTestRenderer;
function button(label: string) {
  return app.root.findByProps({
    accessibilityRole: 'button',
    accessibilityLabel: label,
  });
}
async function press(...labels: string[]) {
  for (const label of labels)
    await act(async () => {
      await button(label).props.onPress();
    });
}
function type(value: string) {
  act(() => app.root.findByType(TextInput).props.onChangeText(value));
}
function shows(label: string) {
  return app.root.findAllByType(Text).some(n => n.props.children === label);
}
beforeEach(async () => {
  jest.clearAllMocks();
  native.saveReading.mockResolvedValue(undefined);
  native.readText.mockImplementation(async (_, i) => 'chapter ' + i);
  native.documents.mockResolvedValue([north, south]);
  native.shelves.mockResolvedValue([]);
  native.saveShelf.mockResolvedValue(2);
  native.readSection.mockImplementation(async (_, i) => ({
    count: 3,
    text: 'chapter ' + i,
    description: 'A novel',
  }));
  await act(async () => {
    app = create(<App />);
  });
});
afterEach(async () => {
  await act(async () => app.unmount());
});

test('sidebar and reading controls use the themed icon set and keep their button labels', async () => {
  expect(button('Open menu').findByType(AppIcon).props.name).toBe('menu');
  expect(button('Search Library').findByType(AppIcon).props.name).toBe(
    'search',
  );
  expect(button('Sort and layout').findByType(AppIcon).props.name).toBe('sort');
  await press('Open menu');
  const navigation = {
    Library: 'library',
    'All Documents': 'documents',
    'Reading Now': 'reading',
    Favorites: 'favorites',
    'To Read': 'later',
    Finished: 'finished',
    Bookshelves: 'shelves',
    'Create Bookshelf': 'create',
    'Reading Statistics': 'statistics',
    Settings: 'settings',
  };
  for (const [label, name] of Object.entries(navigation)) {
    const icon = button(label).findByType(AppIcon);
    expect(icon.props.name).toBe(name);
    expect(icon.findByType(Image).props.accessible).toBe(false);
  }
  await press('Settings');
  for (const theme of themes) {
    await act(async () => {
      app.root
        .findByProps({
          accessibilityRole: 'radio',
          accessibilityLabel: theme.name,
        })
        .props.onPress();
    });
    const icon = app.root.findByType(AppIcon);
    expect(
      StyleSheet.flatten(icon.findByType(Image).props.style).tintColor,
    ).toBe(theme.accent);
  }
  await press('Cancel', 'Open North');
  await reveal();
  expect(button('Close reader').findByType(AppIcon).props.name).toBe('close');
  expect(button('Increase size').findByType(AppIcon).props.name).toBe('create');
  expect(button('Decrease size').findByType(AppIcon).props.name).toBe(
    'decrease',
  );
});

test('favorite stays independent from reading status and bulk undo restores both books', async () => {
  await press(
    'Options for North',
    'Add to Favorites',
    'Options for North',
    'Finished',
  );
  act(() => button('Open North').props.onLongPress());
  await press('Select South', 'Selected book actions', 'To Read');
  expect(native.updateBooks).toHaveBeenLastCalledWith([
    { id: '1', inLibrary: true, favorite: true, readingStatus: 'later' },
    { id: '2', inLibrary: true, favorite: false, readingStatus: 'later' },
  ]);
  await press('Undo', 'Open menu', 'Finished');
  expect(button('Open North')).toBeDefined();
  expect(() => button('Open South')).toThrow();
  await press(
    'Open menu',
    'Favorites',
    'Options for North',
    'Remove from Favorites',
  );
  expect(() => button('Open North')).toThrow();
});

test('create a shelf from the book menu, rename it and undo deletion with membership intact', async () => {
  await press('Options for North', 'Add to Bookshelf', 'Create Bookshelf');
  type('  Weekend  ');
  await press('Create');
  expect(native.saveShelf).toHaveBeenCalledWith(0, 'Weekend', ['1']);
  await press('Open menu', 'Bookshelves', 'Edit Weekend');
  type('Travel');
  await press('Save name', 'Edit Travel', 'Delete bookshelf');
  expect(native.deleteShelf).toHaveBeenCalledWith(2);
  await press('Undo', 'Travel');
  expect(native.saveShelf).toHaveBeenLastCalledWith(2, 'Travel', ['1']);
  expect(button('Open North')).toBeDefined();
  expect(() => button('Open South')).toThrow();
  await press('Options for North', 'Add to Bookshelf', 'Remove from Travel');
  expect(native.saveShelf).toHaveBeenLastCalledWith(2, 'Travel', []);
  await press('Back to Bookshelves', 'Open menu', 'Library');
  expect(button('Open North')).toBeDefined();
});

test('search, change display and inspect book details without recording a reading session', async () => {
  await press('Search Library');
  type('amy');
  expect(() => button('Open North')).toThrow();
  expect(button('Open South')).toBeDefined();
  await press(
    'Close search',
    'Sort and layout',
    'Author',
    '3 per row',
    'Apply',
    'Options for North',
    'Book Information',
  );
  expect(native.readSection).toHaveBeenCalledWith('1', -1);
  expect(shows('A novel')).toBe(true);
  expect(native.saveReading).not.toHaveBeenCalled();
});

async function layout(testID: string, height: number) {
  await act(async () => {
    app.root
      .findByProps({ testID })
      .props.onLayout({ nativeEvent: { layout: { height } } });
  });
}

async function scrollReader(y: number) {
  await act(async () => {
    app.root
      .findByProps({ testID: 'reading-flow' })
      .props.onScroll({ nativeEvent: { contentOffset: { y } } });
  });
}

test('scrolling into the next chapter updates reading progress and resume without navigation buttons', async () => {
  await press('Open North');
  expect(() => button('Next section')).toThrow();
  expect(() => button('Previous section')).toThrow();
  expect(() => button('Go to section')).toThrow();
  await layout('reading-flow', 600);
  await layout('reading-block-0', 1200);
  await layout('reading-block-1', 1200);
  expect(shows('chapter 0')).toBe(true);
  expect(shows('chapter 1')).toBe(true);
  expect(shows('chapter 2')).toBe(false);
  await scrollReader(1800);
  expect(shows('chapter 2')).toBe(true);
  await reveal();
  await press('Close reader');
  expect(native.saveReading).toHaveBeenLastCalledWith(
    '1',
    '1:0.500000:flow',
    0.5,
    expect.any(Number),
  );
  const card = button('Resume North');
  expect(card.findByType(Image).props.source).toEqual({ uri: north.coverUri });
  expect(shows('Zed')).toBe(true);
  expect(card.props.accessibilityValue.text).toBe('50% read');
  await press('Resume North');
  expect(native.readSection).toHaveBeenLastCalledWith('1', 1);
  await reveal();
  await press('Close reader', 'Open menu', 'Reading Now');
  expect(button('Open North')).toBeDefined();
  await press('Open menu', 'Reading Statistics');
  expect(shows('Reading Statistics')).toBe(true);
});

test('three-book mode uses saved covers, keeps missing artwork readable and resumes the chosen book', async () => {
  const recent = {
    readingStatus: 'reading',
    progress: 0.25,
    position: '1:0.250000',
  };
  native.documents.mockResolvedValue([
    { ...north, ...recent, openedAt: 2 },
    { ...south, ...recent, openedAt: 1 },
    {
      ...north,
      ...recent,
      id: '3',
      title: 'East',
      openedAt: 3,
      coverUri: 'file:///east-cover.jpg',
    },
    { ...north, ...recent, id: '4', title: 'West', openedAt: 0 },
  ]);
  await press('Open menu', 'Settings');
  await act(async () => {
    app.root
      .findByProps({
        accessibilityRole: 'radio',
        accessibilityLabel: 'Three books',
      })
      .props.onPress();
  });
  await press('Save changes');
  expect(button('Resume East').findByType(Image).props.source.uri).toBe(
    'file:///east-cover.jpg',
  );
  expect(button('Resume North').findByType(Image).props.source.uri).toBe(
    north.coverUri,
  );
  const fallback = button('Resume South');
  expect(fallback.findAllByType(Image)).toHaveLength(0);
  expect(
    fallback.findAllByType(Text).some(node => node.props.children === 'PDF'),
  ).toBe(true);
  expect(() => button('Resume West')).toThrow();
  await press('Resume North');
  expect(native.readSection).toHaveBeenLastCalledWith('1', 1);
});

test('PDF pages scroll vertically with zoom and retry a failed save', async () => {
  native.readSection.mockResolvedValue({
    count: 12,
    imageUri: 'file:///page.jpg',
    aspectRatio: 0.7,
  });
  await press('Open South');
  expect(() => button('Next page')).toThrow();
  expect(() => button('Previous page')).toThrow();
  await layout('reading-flow', 600);
  await layout('reading-block-0', 900);
  await layout('reading-block-1', 900);
  await scrollReader(1200);
  expect(native.readSection).toHaveBeenLastCalledWith('2', 2);
  await layout('reading-block-2', 900);
  await reveal(true);
  await press('Increase size');
  await layout('reading-block-0', 1350);
  await layout('reading-block-1', 1350);
  await layout('reading-block-2', 1350);
  native.saveReading.mockRejectedValueOnce(new Error('storage full'));
  await press('Close reader');
  expect(button('Close without saving')).toBeDefined();
  await press('Close reader');
  expect(button('Resume South')).toBeDefined();
  expect(native.saveReading).toHaveBeenLastCalledWith(
    '2',
    '1:0.333333:flow',
    expect.any(Number),
    expect.any(Number),
  );
});

test('failed changes and unreadable books leave the Library unchanged', async () => {
  native.updateBooks.mockRejectedValueOnce(new Error('write failed'));
  await press('Options for North', 'Add to Favorites', 'Options for North');
  expect(button('Add to Favorites')).toBeDefined();
  native.readSection.mockRejectedValueOnce(new Error('missing file'));
  await press('Cancel', 'Open North', 'Close reader');
  expect(native.saveReading).not.toHaveBeenCalled();
  expect(button('Open North')).toBeDefined();
});

async function reveal(pdf = false) {
  const surface = app.root.findByProps({ testID: 'reader-surface' });
  await act(async () => {
    surface.props.onTouchStart({
      nativeEvent: {
        pageX: 150,
        pageY: 200,
        touches: [{ pageX: 150, pageY: 200 }],
      },
    });
    surface.props.onTouchEnd({ nativeEvent: { touches: [] } });
    if (pdf) await new Promise<void>(resolve => setTimeout(resolve, 270));
  });
}

test('immersive reading opens with hidden controls and allows private notes and search', async () => {
  await press('Open North');
  expect(() => button('Close reader')).toThrow();
  await reveal();
  await press('Bookmarks and notes', 'Bookmark this spot');
  type('Important');
  await press('Save bookmark', 'Bookmarks and notes');
  expect(button('Important')).toBeDefined();
  await press('Edit bookmark 1', 'Delete bookmark', 'Bookmarks and notes');
  expect(() => button('Important')).toThrow();
  await press('Cancel', 'Search in book');
  type('chapter 2');
  await press('Search', '3 · chapter 2');
  expect(native.readSection).toHaveBeenLastCalledWith('1', 2);
  expect(() => button('Close reader')).toThrow();
  await reveal();
  await press('Reading settings');
  expect(shows('Reading settings')).toBe(true);
  await press('Apply', 'Close reader');
});

test('a chapter jump keeps the most recent location and hides controls', async () => {
  await press('Open North');
  await reveal();
  await press('Contents');
  type('2');
  await press('Go');
  expect(native.readSection).toHaveBeenCalledWith('1', 1);
  await reveal();
  await press('Close reader');
  expect(native.saveReading).toHaveBeenLastCalledWith(
    '1',
    '1:0:flow:0',
    1 / 3,
    expect.any(Number),
  );
});

test('large libraries mount only nearby covers while search reaches every row', async () => {
  const books = Array.from({ length: 5000 }, (_, i) => ({
    ...north,
    id: String(i),
    title: 'Volume ' + i,
  }));
  native.documents.mockResolvedValue(books);
  await press('Open menu', 'Settings', 'Cancel');
  expect(button('Open Volume 0')).toBeDefined();
  const covers = app.root
    .findAllByType(Image)
    .filter(n => n.props.source?.uri === north.coverUri);
  expect(covers.length).toBeGreaterThan(0);
  expect(covers.length).toBeLessThan(100);
  await press('Search Library');
  type('Volume 4999');
  expect(button('Open Volume 4999')).toBeDefined();
  expect(() => button('Open Volume 0')).toThrow();
});

test('custom shelf display and ordering are independent of Library', async () => {
  native.shelves.mockResolvedValue([
    { id: 2, name: 'Reading nook', bookIds: ['1', '2'] },
    { id: 3, name: 'Other', bookIds: ['1'] },
  ]);
  await press(
    'Open menu',
    'Settings',
    'Cancel',
    'Open menu',
    'Bookshelves',
    'Arrange shelves',
    'Move Other up',
    'Save order',
    'Reading nook',
    'Shelf appearance',
  );
  await act(async () =>
    app.root
      .findByProps({ accessibilityRole: 'radio', accessibilityLabel: 'Wood' })
      .props.onPress(),
  );
  await press('Arrange books', 'Move South up', 'Save order');
  const titles = () =>
    app.root
      .findAll(
        node =>
          node.props.accessibilityRole === 'button' &&
          typeof node.props.onPress === 'function' &&
          node.props.accessibilityLabel?.startsWith('Open '),
      )
      .map(n => n.props.accessibilityLabel);
  expect(titles()).toEqual(['Open South', 'Open North']);
  await press('Back to Bookshelves', 'Open menu', 'Library');
  expect(titles().slice(-2)).toEqual(['Open North', 'Open South']);
  expect(native.updateBooks).not.toHaveBeenCalled();
});
