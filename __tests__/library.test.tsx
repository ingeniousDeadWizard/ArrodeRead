import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import {
  FlatList,
  Image,
  Platform,
  ScrollView,
  StyleSheet,
  TextInput,
  Text,
} from 'react-native';
import device, { type SelectionAction } from '../src/reader/NativeReaderDevice';
import App from '../App';
import { AppIcon } from '../src/components/AppIcon';
import { QuickPress } from '../src/components/QuickPress';
import { LibrarySheet } from '../src/library/LibrarySheet';
import { ReaderStatus } from '../src/reader/ReaderStatus';
import { themes } from '../src/theme/themes';
import catalog, { type CatalogBook } from '../src/documents/NativeBookCatalog';

jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);
const mockReader: Record<string, string> = {};
let mockViewport = false;
jest.mock('../src/reader/viewport', () => ({
  get NativeViewport() {
    return mockViewport ? 'MockViewport' : undefined;
  },
}));
let mockSelect: (event: SelectionAction) => Promise<void>;
jest.mock('../src/reader/NativeReaderDevice', () => ({
  onSelection: (listener: typeof mockSelect) => {
    mockSelect = listener;
    return { remove: jest.fn() };
  },
  display: jest.fn(async () => undefined),
  battery: jest.fn(async () => 86),
  bindSelection: jest.fn(),
  translate: jest.fn(),
}));
jest.mock('../src/reader/ArrodeInkNativeComponent', () => ({
  __esModule: true,
  default: 'MockInk',
}));
jest.mock('@react-native-async-storage/async-storage', () => ({
  createAsyncStorage: (name: string) => ({
    getMany: async () =>
      name === 'reader' ? { ...mockReader } : { themeId: 'mono' },
    setMany: async (values: Record<string, string>) => {
      if (name === 'reader') Object.assign(mockReader, values);
    },
  }),
}));
jest.mock('../src/documents/NativeBookCatalog', () => ({
  documents: jest.fn(),
  access: jest.fn(),
  setInLibrary: jest.fn(),
  shelves: jest.fn(),
  updateBooks: jest.fn(),
  saveShelf: jest.fn(),
  deleteShelf: jest.fn(),
  readSection: jest.fn(),
  readText: jest.fn(),
  selectPdf: jest.fn(),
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
  for (const key of Object.keys(mockReader)) delete mockReader[key];
  native.saveReading.mockResolvedValue(undefined);
  native.readText.mockImplementation(async (_, i) => 'chapter ' + i);
  native.documents.mockResolvedValue([north, south]);
  native.access.mockResolvedValue('manual');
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
  expect(() => button('Increase size')).toThrow();
  expect(() => button('Decrease size')).toThrow();
  expect(button('Highlights and notes').findByType(AppIcon).props.name).toBe(
    'quotes',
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
  await pinch(150);
  expect(zoomStyle().transform).toContainEqual({ scale: 1.5 });
  expect(zoomStyle().height).toBe(400);
  expect(mockReader.preferences).toBeUndefined();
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
  await press('Add bookmark', 'Chapters and pages');
  expect(button('Bookmark 1 · Page 1')).toBeDefined();
  await press('Cancel', 'Highlights and notes');
  expect(() => button('Bookmark this spot')).toThrow();
  await press('Cancel');
  await act(async () =>
    mockSelect({
      action: 'Select',
      bookId: '1',
      index: 0,
      start: 0,
      text: 'chapter',
      anchor: 210,
    }),
  );
  await press('More actions', 'Add note');
  type('Important');
  await press('Save note');
  await reveal();
  await press('Highlights and notes');
  expect(button('Important')).toBeDefined();
  await press('Edit note 1', 'Delete note');
  await reveal();
  await press('Highlights and notes');
  expect(() => button('Important')).toThrow();
  await press('Cancel', 'Search in book');
  type('chapter 2');
  await press('Search', '3 · chapter 2');
  expect(native.readSection).toHaveBeenLastCalledWith('1', 2);
  expect(() => button('Close reader')).toThrow();
  await reveal();
  await press('Reading settings');
  expect(shows('Reading settings')).toBe(true);
  expect(() => button('Apply')).toThrow();
  await press('Close', 'Close reader');
});

async function chooseReadingOption(label: string) {
  await act(async () => {
    app.root
      .findByProps({ accessibilityLabel: label, accessibilityRole: 'radio' })
      .props.onPress();
  });
}

test('full-screen reading reserves no footer and only shows progress and details with controls', async () => {
  mockReader.preferences = JSON.stringify({ status: 'Details' });
  await press('Open North');
  const railVisible = () =>
    app.root.findAllByProps({ testID: 'reader-seek' }).length > 0;
  expect(railVisible()).toBe(false);
  expect(app.root.findAllByType(ReaderStatus)).toHaveLength(0);
  expect(device!.battery).not.toHaveBeenCalled();
  await reveal();
  expect(railVisible()).toBe(true);
  expect(app.root.findByType(ReaderStatus)).toBeDefined();
  expect(device!.battery).toHaveBeenCalledTimes(1);
  await reveal();
  expect(railVisible()).toBe(false);
  expect(app.root.findAllByType(ReaderStatus)).toHaveLength(0);
  await reveal();
  await press('Reading settings', 'More settings');
  await chooseReadingOption('Progress in controls Hidden');
  await press('Close');
  expect(railVisible()).toBe(false);
  expect(button('Chapters and pages')).toBeDefined();
});

test('the sun button opens reading brightness and restores system brightness', async () => {
  mockReader.preferences = JSON.stringify({ brightness: 0.5 });
  await press('Open South');
  await reveal(true);
  expect(button('Brightness').findByType(AppIcon).props.name).toBe(
    'brightness',
  );
  await press('Brightness', 'Increase brightness');
  expect(shows('Reading settings')).toBe(false);
  expect(device!.display).toHaveBeenLastCalledWith(
    true,
    false,
    true,
    0.55,
    'auto',
  );
  expect(JSON.parse(mockReader.preferences).brightness).toBe(0.55);
  await press('Use system brightness', 'Close brightness');
  expect(device!.display).toHaveBeenLastCalledWith(
    true,
    false,
    true,
    -1,
    'auto',
  );
  expect(() => button('Increase brightness')).toThrow();
  expect(button('Reading settings')).toBeDefined();
});

test('the whole settings sheet remains usable until three seconds after the last adjustment', async () => {
  await press('Open North');
  await reveal();
  await press('Reading settings');
  expect(button('More settings')).toBeDefined();
  expect(() => button('Import font')).toThrow();
  expect(() => button('Decrease side margins')).toThrow();
  expect(() => button('Close reader')).toThrow();
  const sheet = () => app.root.findByType(LibrarySheet);
  async function idle(ms: number) {
    await act(async () => {
      await new Promise<void>(resolve => setTimeout(resolve, ms));
    });
  }
  expect(sheet().props.preview).toBe(false);
  await press('Increase font size');
  expect(sheet().props.preview).toBe(true);
  await idle(1400);
  expect(sheet().props.preview).toBe(true);
  await press('Decrease line spacing');
  await idle(2100);
  expect(sheet().props.preview).toBe(true);
  expect(JSON.parse(mockReader.preferences)).toMatchObject({
    size: 21,
    spacing: 1.5,
  });
  await idle(1200);
  expect(sheet().props.preview).toBe(false);
  await chooseReadingOption('Page colors Sepia');
  await press('More settings');
  expect(sheet().props.preview).toBe(true);
  expect(button('Import font')).toBeDefined();
  await press('Fewer settings', 'Close');
  expect(shows('Reading settings')).toBe(false);
}, 15000);

test('tapping outside a translucent settings sheet closes it immediately and keeps changes', async () => {
  await press('Open North');
  await reveal();
  await press('Reading settings', 'Increase font size');
  const sheet = app.root.findByType(LibrarySheet);
  expect(sheet.props.preview).toBe(true);
  const backdrop = sheet
    .findAllByType(QuickPress)
    .find(n => n.props.accessible === false)!;
  act(() => backdrop.props.onPress());
  expect(shows('Reading settings')).toBe(false);
  expect(button('Close reader')).toBeDefined();
  expect(JSON.parse(mockReader.preferences).size).toBe(21);
  await press('Reading settings');
  expect(app.root.findByType(LibrarySheet).props.preview).toBe(false);
});

test('reading controls apply immediately and persist after closing the sheet', async () => {
  await press('Open North');
  await reveal();
  await press(
    'Reading settings',
    'Increase font size',
    'Decrease line spacing',
    'More settings',
    'Increase paragraph spacing',
    'Decrease side margins',
    'Increase brightness',
  );
  expect(JSON.parse(mockReader.preferences)).toMatchObject({
    size: 21,
    spacing: 1.5,
    paragraph: 12,
    margin: 20,
    brightness: 0.05,
  });
  expect(button('Decrease brightness').props.disabled).toBe(true);
  await chooseReadingOption('Typeface Serif');
  await chooseReadingOption('Alignment Center');
  const chapter = app.root
    .findAllByType(Text)
    .find(n => n.props.children === 'chapter 0')!;
  expect(StyleSheet.flatten(chapter.props.style)).toMatchObject({
    fontSize: 21,
    fontFamily: 'serif',
    textAlign: 'center',
  });
  await press(
    'Use system brightness',
    'Keep screen awake',
    'Close',
    'Reading settings',
  );
  expect(JSON.parse(mockReader.preferences)).toMatchObject({
    font: 'serif',
    align: 'center',
    brightness: -1,
    awake: false,
  });
  await press('More settings', 'Reset reading settings');
  expect(JSON.parse(mockReader.preferences)).toMatchObject({
    size: 20,
    awake: true,
    font: 'sans-serif',
  });
  expect(shows('Reading settings')).toBe(true);
});

test('vertical swipes scroll the settings sheet and horizontal drags stay on one slider until release or cancellation', async () => {
  await press('Open North');
  await reveal();
  await press('Reading settings');
  const slider = () =>
    app.root.findByProps({
      accessibilityRole: 'adjustable',
      accessibilityLabel: 'Font size',
    }).props;
  const scrollable = () =>
    app.root
      .findAllByType(ScrollView)
      .find(n => n.props.keyboardShouldPersistTaps === 'handled')!.props
      .scrollEnabled;
  const touch = (name: string, x: number, y: number) =>
    act(() => {
      slider()[name]({
        nativeEvent: {
          pageX: x + 50,
          pageY: y,
          locationX: x,
          touches: name === 'onTouchEnd' ? [] : [{}],
        },
      });
    });
  act(() => slider().onLayout({ nativeEvent: { layout: { width: 218 } } }));
  touch('onTouchStart', 39, 100);
  touch('onTouchMove', 41, 130);
  touch('onTouchMove', 180, 140);
  touch('onTouchEnd', 180, 140);
  expect(scrollable()).toBe(true);
  expect(mockReader.preferences).toBeUndefined();
  touch('onTouchStart', 39, 100);
  touch('onTouchMove', 109, 102);
  expect(scrollable()).toBe(false);
  expect(app.root.findByType(LibrarySheet).props.preview).toBe(true);
  expect(slider().accessibilityValue.now).toBe(26);
  expect(mockReader.preferences).toBeUndefined();
  touch('onTouchMove', 280, 400);
  touch('onTouchEnd', 280, 400);
  expect(scrollable()).toBe(true);
  expect(JSON.parse(mockReader.preferences).size).toBe(40);
  expect(button('Increase font size').props.disabled).toBe(true);
  touch('onTouchStart', 190, 100);
  touch('onTouchMove', -20, 100);
  act(() => slider().onTouchCancel());
  expect(scrollable()).toBe(true);
  expect(JSON.parse(mockReader.preferences).size).toBe(12);
  touch('onTouchStart', 109, 100);
  touch('onTouchEnd', 109, 100);
  expect(JSON.parse(mockReader.preferences).size).toBe(26);
  act(() =>
    slider().onAccessibilityAction({
      nativeEvent: { actionName: 'increment' },
    }),
  );
  expect(JSON.parse(mockReader.preferences).size).toBe(27);
});

test('custom color diagram edits paper and text separately, then restores scrolling and keeps the last readable pair', async () => {
  await press('Open North');
  await reveal();
  await press('Reading settings');
  await chooseReadingOption('Page colors Custom');
  const area = (label: string) =>
    app.root.findByProps({
      accessibilityRole: 'adjustable',
      accessibilityLabel: label,
    }).props;
  const square = 'Saturation and brightness';
  for (const label of [square, 'Hue'])
    act(() =>
      area(label).onLayout({
        nativeEvent: { layout: { width: 180, height: 180 } },
      }),
    );
  const pick = (label: string, name: string, x: number, y: number) =>
    act(() =>
      area(label)[name]({ nativeEvent: { locationX: x, locationY: y } }),
    );
  pick(square, 'onResponderGrant', 0, 0);
  expect(app.root.findByType(LibrarySheet).props.locked).toBe(true);
  pick(square, 'onResponderRelease', 0, 0);
  expect(app.root.findByType(LibrarySheet).props.locked).toBe(false);
  expect(JSON.parse(mockReader.preferences)).toMatchObject({
    paper: '#FFFFFF',
    ink: '#302519',
  });
  await chooseReadingOption('Pick text color');
  pick('Hue', 'onResponderGrant', 10, 120);
  pick('Hue', 'onResponderRelease', 10, 120);
  pick(square, 'onResponderGrant', 180, 108);
  pick(square, 'onResponderMove', 180, 108);
  pick(square, 'onResponderRelease', 180, 108);
  expect(JSON.parse(mockReader.preferences)).toMatchObject({
    paper: '#FFFFFF',
    ink: '#000066',
  });
  pick(square, 'onResponderGrant', 0, 0);
  act(() => area(square).onResponderTerminate());
  expect(app.root.findByType(LibrarySheet).props.locked).toBe(false);
  expect(JSON.parse(mockReader.preferences).ink).toBe('#000066');
  await press('Close', 'Reading settings');
  expect(
    app.root.findByProps({ accessibilityLabel: 'Text color' }).props.value,
  ).toBe('#000066');
});

test('page palette samples and Android typefaces apply to book text without changing the library theme', async () => {
  await press('Open North');
  await reveal();
  await press('Reading settings');
  await chooseReadingOption('Page colors Paper');
  await press('More settings');
  await chooseReadingOption('Typeface Serif Mono');
  const chapter = () =>
    app.root.findAllByType(Text).find(n => n.props.children === 'chapter 0')!;
  expect(StyleSheet.flatten(chapter().props.style)).toMatchObject({
    fontFamily: 'serif-monospace',
    color: '#3E3026',
  });
  await chooseReadingOption('Page colors Midnight');
  await chooseReadingOption('Typeface Condensed');
  expect(StyleSheet.flatten(chapter().props.style)).toMatchObject({
    fontFamily: 'sans-serif-condensed',
    color: '#D5E1F0',
  });
  expect(JSON.parse(mockReader.preferences)).toMatchObject({
    font: 'sans-serif-condensed',
    palette: 'Midnight',
  });
  await press('Close', 'Close reader', 'Resume North');
  expect(StyleSheet.flatten(chapter().props.style)).toMatchObject({
    fontFamily: 'sans-serif-condensed',
    color: '#D5E1F0',
  });
});

test('only complete, readable custom color pairs reach the book', async () => {
  mockReader.preferences = JSON.stringify({ palette: 'Custom' });
  await press('Open North');
  await reveal();
  await press('Reading settings');
  const paper = () =>
    app.root.findByProps({ accessibilityLabel: 'Background color' }).props;
  const saved = mockReader.preferences;
  act(() => paper().onChangeText('#FF'));
  expect(mockReader.preferences).toBe(saved);
  act(() => paper().onChangeText('#302519'));
  expect(mockReader.preferences).toBe(saved);
  expect(app.root.findByType(LibrarySheet).props.preview).toBe(false);
  act(() => paper().onChangeText('#FFFFFF'));
  expect(JSON.parse(mockReader.preferences).paper).toBe('#FFFFFF');
  expect(app.root.findByType(LibrarySheet).props.preview).toBe(true);
});

test('a chapter jump keeps the most recent location and hides controls', async () => {
  await press('Open North');
  await reveal();
  await press('Chapters and pages');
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
        { deep: false },
      )
      .map(n => n.props.accessibilityLabel);
  expect(titles()).toEqual(['Open South', 'Open North']);
  await press('Back to Bookshelves', 'Open menu', 'Library');
  expect(titles().slice(-2)).toEqual(['Open North', 'Open South']);
  expect(native.updateBooks).not.toHaveBeenCalled();
});

test('a last-page fling offers completion, and only a deliberate tap moves the book to Finished', async () => {
  native.readSection.mockResolvedValue({ count: 1, text: 'Last page' });
  await press('Open North');
  await layout('reading-flow', 600);
  await layout('reading-block-0', 2000);
  await scrollReader(1380);
  expect(() => button('Mark as finished')).toThrow();
  await act(async () =>
    app.root.findByProps({ testID: 'reading-flow' }).props.onMomentumScrollEnd({
      nativeEvent: {
        contentOffset: { y: 1396 },
        contentSize: { height: 1996 },
        layoutMeasurement: { height: 600 },
      },
    }),
  );
  expect(native.updateBooks).not.toHaveBeenCalled();
  await press('Mark as finished');
  expect(native.saveReading).toHaveBeenLastCalledWith(
    '1',
    expect.any(String),
    1,
    expect.any(Number),
  );
  expect(native.updateBooks).toHaveBeenCalledWith([
    expect.objectContaining({ id: '1', readingStatus: 'finished' }),
  ]);
  expect(() => button('Resume North')).toThrow();
  await press('Open menu', 'Finished');
  expect(button('Open North')).toBeDefined();
});

test('corner bookmark stays subtle in reading mode, supports removal and Undo', async () => {
  await press('Open North');
  expect(() => button('Add bookmark')).toThrow();
  await reveal();
  await press('Add bookmark');
  await reveal();
  expect(() => button('Close reader')).toThrow();
  await press('Remove bookmark');
  expect(JSON.parse(mockReader['marks-1'])).toHaveLength(0);
  await press('Undo');
  expect(JSON.parse(mockReader['marks-1'])[0].kind).toBe('bookmark');
});

test('inline selection saves quotes separately, and sends only explicit translate requests', async () => {
  await press('Open North');
  const selection = {
    bookId: '1',
    index: 0,
    start: 0,
    text: 'chapter',
    action: 'Quote',
    anchor: 220,
  };
  await act(async () => mockSelect(selection));
  expect(device!.translate).not.toHaveBeenCalled();
  expect(JSON.parse(mockReader['marks-1'])[0]).toMatchObject({
    kind: 'quote',
    quote: 'chapter',
  });
  await act(async () => mockSelect({ ...selection, action: 'Translate' }));
  expect(device!.translate).toHaveBeenCalledWith('chapter');
  expect(() => button('Save bookmark')).toThrow();
  await reveal();
  await press('Close reader', 'Open menu', 'Quotes');
  expect(shows('chapter')).toBe(true);
  await press('Quote options for North', 'Remove quote', 'Undo');
  await press('Open quote in North');
  expect(native.readSection).toHaveBeenLastCalledWith('1', 0);
});

test('dragging the slider previews before a single jump and supports returning', async () => {
  await press('Open North');
  await reveal();
  const rail = app.root.findByProps({ testID: 'reader-seek' });
  const event = { nativeEvent: { locationX: 90, layout: { width: 100 } } };
  await act(async () => {
    rail.props.onLayout(event);
    rail.props.onResponderMove(event);
  });
  expect(native.readSection).toHaveBeenCalledTimes(1);
  await act(async () => rail.props.onResponderRelease(event));
  expect(native.readSection).toHaveBeenLastCalledWith('1', 2);
  await reveal();
  await press('Back to passage');
  expect(native.readSection).toHaveBeenLastCalledWith('1', 0);
});

test('quick taps release the cover tint even while Pressable is still pressed', async () => {
  const pressable = button('Open North').find(
    node =>
      typeof node.props.style === 'function' &&
      typeof node.props.onTouchStart === 'function',
  );
  const opacity = () =>
    StyleSheet.flatten(pressable.props.style({ pressed: true })).opacity;
  await act(async () => pressable.props.onTouchStart({}));
  expect(opacity()).toBeLessThan(1);
  await act(async () => pressable.props.onTouchEnd({}));
  expect(opacity()).toBeUndefined();
  await act(async () => pressable.props.onTouchStart({}));
  await act(async () => pressable.props.onTouchCancel({}));
  expect(opacity()).toBeUndefined();
});

test('page drawings survive undo, redo and reopening a PDF without changing the source', async () => {
  native.readSection.mockResolvedValue({
    count: 1,
    imageUri: 'file:///page.jpg',
    aspectRatio: 0.7,
  });
  await press('Open South');
  await reveal(true);
  await press('Draw', 'Arrow');
  const layer = () =>
    app.root.find(n => typeof n.props.onStroke === 'function');
  expect(layer().props.tool).toBe('Arrow');
  const stroke = '["Arrow","#FF973B",3,100,200,900,1000]';
  await act(async () => layer().props.onStroke({ nativeEvent: { stroke } }));
  expect(JSON.parse(mockReader['ink-2-0'])).toEqual([stroke]);
  await press('Undo');
  expect(layer().props.paths).toBe('[]');
  await press('Redo', 'Done', 'Close reader', 'Open South');
  expect(layer().props.paths).toBe('[' + stroke + ']');
  expect(layer().props.tool).toBe('');
  expect(native.updateBooks).not.toHaveBeenCalled();
});

function zoomStyle() {
  return StyleSheet.flatten(
    app.root.findByProps({ testID: 'reading-flow' }).props.style,
  );
}
async function pinch(distance: number) {
  await act(async () =>
    app.root
      .findByProps({ testID: 'reader-surface' })
      .props.onLayout({ nativeEvent: { layout: { width: 400, height: 600 } } }),
  );
  const surface = app.root.findByProps({ testID: 'reader-surface' });
  const fingers = (d: number) => ({
    nativeEvent: {
      pageX: 10,
      pageY: 20,
      touches: [
        { pageX: 10, pageY: 20 },
        { pageX: 10 + d, pageY: 20 },
      ],
    },
  });
  const before = zoomStyle();
  await act(async () => {
    surface.props.onTouchStart(fingers(100));
  });
  await act(async () => {
    surface.props.onTouchMove(fingers((100 + distance) / 2));
    surface.props.onTouchMove(fingers(distance));
  });
  expect(zoomStyle()).toEqual(before);
  await act(async () => {
    surface.props.onTouchEnd({ nativeEvent: { touches: [] } });
  });
}

test('native zoom preserves text layout and saves only the settled viewport position', async () => {
  mockViewport = true;
  try {
    await press('Open North');
    await layout('reading-flow', 600);
    await layout('reading-block-0', 1200);
    await layout('reading-block-1', 1200);
    const change = (scale: number, offset: number, active: boolean) =>
      act(async () => {
        app.root
          .find(n => typeof n.props.onViewportChange === 'function')
          .props.onViewportChange({ nativeEvent: { scale, offset, active } });
      });
    await change(1, 0, true);
    await scrollReader(1500);
    expect(shows('chapter 2')).toBe(false);
    await change(2, 600, false);
    expect(zoomStyle().transform).toBeUndefined();
    expect(mockReader.preferences).toBeUndefined();
    await reveal();
    await press('Close reader');
    expect(native.saveReading).toHaveBeenCalledWith(
      '1',
      '0:0.500000:flow',
      1 / 6,
      expect.any(Number),
    );
  } finally {
    mockViewport = false;
  }
});

test('reading PDF images defers text extraction until Text view', async () => {
  const oldVersion = Object.getOwnPropertyDescriptor(Platform, 'Version');
  Object.defineProperty(Platform, 'Version', { configurable: true, value: 35 });
  try {
    native.readSection.mockResolvedValue({
      count: 1,
      imageUri: 'file:///page.jpg',
      aspectRatio: 0.7,
    });
    await press('Open South');
    await layout('reading-flow', 600);
    await layout('reading-block-0', 900);
    await scrollReader(200);
    expect(native.readText).not.toHaveBeenCalled();
    await reveal(true);
    await press('Text view');
    expect(native.readText).toHaveBeenCalledWith('2', 0);
    expect(shows('chapter 0')).toBe(true);
  } finally {
    if (oldVersion) Object.defineProperty(Platform, 'Version', oldVersion);
    else Reflect.deleteProperty(Platform, 'Version');
  }
});

test('pinch magnifies text without changing preferences, and saved highlights open on the page', async () => {
  await press('Open North');
  await pinch(125);
  expect(zoomStyle().transform).toContainEqual({ scale: 1.25 });
  expect(mockReader.preferences).toBeUndefined();
  await act(async () =>
    mockSelect({
      action: 'Select',
      bookId: '1',
      index: 0,
      start: 0,
      text: 'chapter',
      anchor: 180,
    }),
  );
  await press('Highlight in Mint');
  expect(JSON.parse(mockReader['marks-1'])[0]).toMatchObject({
    kind: 'quote',
    color: '#99DEC2',
  });
  await act(async () =>
    app.root
      .findByProps({ accessibilityLabel: 'Edit marked text' })
      .props.onPress(),
  );
  await press('Delete highlight');
  expect(JSON.parse(mockReader['marks-1'])).toEqual([]);
  await press('Undo');
  expect(JSON.parse(mockReader['marks-1'])).toHaveLength(1);
});

test('long press on a rendered PDF saves a selectable quote with zoom-independent geometry', async () => {
  const oldVersion = Object.getOwnPropertyDescriptor(Platform, 'Version');
  Object.defineProperty(Platform, 'Version', { configurable: true, value: 35 });
  try {
    mockReader.preferences = JSON.stringify({ palette: 'Sepia' });
    native.readSection.mockResolvedValue({
      count: 2,
      aspectRatio: 0.7,
      imageUri: 'file:///page.jpg',
    });
    const boxes = [[0.15, 0.38, 0.4, 0.41]];
    native.selectPdf.mockResolvedValue(
      JSON.stringify({ text: 'Arrode', boxes, start: 42 }),
    );
    await press('Open South');
    const page = app.root.findByProps({ testID: 'pdf-page-0' });
    const img = page.findByType(Image);
    expect(img.props.fadeDuration).toBe(0);
    const { width, height } = StyleSheet.flatten(img.props.style);
    await act(async () =>
      page.props.onLongPress({
        nativeEvent: {
          touches: [{}],
          locationX: width / 4,
          locationY: height * 0.4,
          pageY: 320,
        },
      }),
    );
    expect(native.selectPdf).toHaveBeenCalledWith('2', 0, 0.25, 0.4, 0.25, 0.4);
    expect(app.root.findByProps({ testID: 'selection-end' })).toBeDefined();
    await press('Highlight in Blue');
    expect(JSON.parse(mockReader['marks-2'])[0]).toMatchObject({
      kind: 'quote',
      color: '#A9D5FF',
      boxes,
    });
    await press('Edit marked text');
    await act(async () =>
      app.root
        .findByProps({ accessibilityRole: 'radio', accessibilityLabel: 'Rose' })
        .props.onPress(),
    );
    await press('Save highlight');
    expect(JSON.parse(mockReader['marks-2'])[0]).toMatchObject({
      color: '#F9B6C7',
      boxes,
    });
    await press('Edit marked text', 'Delete highlight');
    expect(JSON.parse(mockReader['marks-2'])).toEqual([]);
  } finally {
    if (oldVersion) Object.defineProperty(Platform, 'Version', oldVersion);
    else Reflect.deleteProperty(Platform, 'Version');
  }
});

test('reflowable books can be drawn on without mixing drawings with text marks', async () => {
  await press('Open North');
  await reveal();
  await press('Draw', 'Rectangle');
  const layer = app.root.find(n => typeof n.props.onStroke === 'function');
  const stroke = '["Rectangle","#FF973B",3,100,200,900,1000]';
  await act(async () => layer.props.onStroke({ nativeEvent: { stroke } }));
  expect(JSON.parse(mockReader['ink-1-text-0'])).toEqual([stroke]);
  expect(mockReader['marks-1']).toBeUndefined();
});

test.each(['EPUB', 'TXT', 'FB2', 'FB2.ZIP'])(
  '%s magnification preserves text layout and resets on close',
  async format => {
    mockReader.preferences = JSON.stringify({
      size: 18,
      spacing: 1.7,
      margin: 13,
      palette: 'Sepia',
    });
    const original = mockReader.preferences;
    native.documents.mockResolvedValue([{ ...north, format }]);
    await press('Open menu', 'All Documents', 'Open North');
    const typography = () =>
      StyleSheet.flatten(
        app.root.findAllByType(Text).find(t => t.props.selectable)!.props.style,
      );
    const before = typography();
    expect(before.fontSize).toBe(18);
    await pinch(200);
    expect(zoomStyle().transform).toContainEqual({ scale: 2 });
    expect(zoomStyle().width).toBe(400);
    expect(typography()).toEqual(before);
    expect(mockReader.preferences).toBe(original);
    await reveal();
    await press('Close reader', 'Open North');
    await pinch(100);
    expect(zoomStyle().transform).toContainEqual({ scale: 1 });
  },
);

test('All Documents reads outside Library, updates progress and returns to the same filtered list', async () => {
  native.documents.mockResolvedValue([{ ...north, inLibrary: false }, south]);
  await press('Open menu', 'All Documents', 'EPUB');
  const search = app.root.findByProps({
    accessibilityLabel: 'Search documents',
  });
  await act(async () => search.props.onChangeText('nor'));
  const list = app.root.findByType(FlatList);
  await press('Open North');
  await layout('reading-flow', 600);
  await layout('reading-block-0', 1200);
  await layout('reading-block-1', 1200);
  await scrollReader(900);
  await reveal();
  await press('Close reader');
  expect(native.saveReading).toHaveBeenCalledWith(
    '1',
    '0:0.750000:flow',
    0.25,
    expect.any(Number),
  );
  expect(native.setInLibrary).not.toHaveBeenCalled();
  expect(native.updateBooks).not.toHaveBeenCalled();
  expect(app.root.findByType(FlatList)).toBe(list);
  expect(search.props.value).toBe('nor');
  expect(button('EPUB').props.accessibilityState.selected).toBe(true);
  expect(button('Open North').props.accessibilityValue.text).toBe('25% read');
  expect(button('Add North to Library')).toBeDefined();
  await press('Open North');
  expect(native.readSection).toHaveBeenLastCalledWith('1', 0);
});

test('holding a document opens details and permits explicit membership changes', async () => {
  native.documents.mockResolvedValue([
    { ...north, inLibrary: false, folder: 'Books' },
  ]);
  await press('Open menu', 'All Documents');
  await act(async () => button('Open North').props.onLongPress());
  expect(native.readSection).toHaveBeenCalledWith('1', -1);
  expect(shows('Books')).toBe(true);
  expect(button('Open document')).toBeDefined();
  await press('Add to Library');
  expect(native.setInLibrary).toHaveBeenCalledWith('1', true);
  expect(native.saveReading).not.toHaveBeenCalled();
});
