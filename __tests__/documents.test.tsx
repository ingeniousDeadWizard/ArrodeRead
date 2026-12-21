import {
  Animated,
  Image,
  PanResponder,
  FlatList,
  Modal,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { create, act, type ReactTestRenderer } from 'react-test-renderer';
import App from '../App';
import catalog, { type CatalogBook } from '../src/documents/NativeBookCatalog';
import { importBook } from '../src/library/importBook';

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
  access: jest.fn(),
  documents: jest.fn(),
  openAccessSettings: jest.fn(),
  addFile: jest.fn(),
  setInLibrary: jest.fn(),
}));
jest.mock('../src/library/importBook', () => ({ importBook: jest.fn() }));

const native = jest.mocked(catalog!);
const epub: CatalogBook = {
  id: '1',
  uri: 'content://books/1',
  title: 'North',
  format: 'EPUB',
  inLibrary: false,
  available: true,
};
const pdf = {
  ...epub,
  id: '2',
  uri: 'content://books/2',
  title: 'South',
  format: 'PDF',
};
let app: ReactTestRenderer;
let rows: CatalogBook[];

function shows(label: string) {
  return app.root
    .findAllByType(Text)
    .some(node => node.props.children === label);
}

function touchBackground(
  gesture: 'tap' | 'scroll' | 'swipe' | 'cancel' | 'control' = 'tap',
) {
  const view = app.root
    .findAllByType(View)
    .find(
      node =>
        node.props.importantForAccessibility === 'auto' &&
        node.props.onTouchEnd,
    )!;
  const event = (pageX: number, pageY: number, touches = [{}]) => ({
    nativeEvent: { pageX, pageY, touches },
  });
  let finish!: () => void;
  const timing = jest.spyOn(Animated, 'timing').mockReturnValueOnce({
    start: callback => {
      finish = () => callback?.({ finished: true });
    },
    stop: jest.fn(),
    reset: jest.fn(),
  });
  try {
    act(() => {
      // A child control that claims the responder prevents the start from bubbling.
      if (gesture !== 'control') {
        expect(view.props.onStartShouldSetResponder(event(40, 80))).toBe(false);
      }
      if (gesture === 'scroll') view.props.onTouchMove(event(40, 150));
      if (gesture === 'swipe') view.props.onTouchMove(event(150, 80));
      if (gesture === 'cancel') view.props.onTouchCancel();
      else view.props.onTouchEnd(event(41, 81, []));
    });
    if (gesture === 'tap') expect(timing).toHaveBeenCalledTimes(1);
    else expect(timing).not.toHaveBeenCalled();
  } finally {
    timing.mockRestore();
  }
  return () => act(finish);
}

function dismissNotice() {
  const finishFade = touchBackground();
  finishFade();
}

async function press(label: string) {
  const button = app.root.findByProps({
    accessibilityRole: 'button',
    accessibilityLabel: label,
  });
  await act(async () => {
    await button.props.onPress();
  });
}

function libraryTitles() {
  return app.root
    .findAll(
      node =>
        node.props.accessibilityRole === 'button' &&
        typeof node.props.onPress === 'function',
      { deep: false },
    )
    .map(node => node.props.accessibilityLabel as string | undefined)
    .filter((label): label is string => !!label?.startsWith('Options for '))
    .map(label => label.slice('Options for '.length));
}

async function removeFromLibrary(title: string) {
  await press(`Options for ${title}`);
  await press(`Remove ${title} from Library`);
}

beforeEach(async () => {
  jest.clearAllMocks();
  rows = [epub, pdf];
  native.access.mockResolvedValue('granted');
  native.documents.mockImplementation(async () => rows);
  native.setInLibrary.mockImplementation(async (id, selected) => {
    rows = rows.map(book =>
      book.id === id ? { ...book, inLibrary: selected } : book,
    );
  });
  await act(async () => {
    app = create(<App />);
  });
});
afterEach(async () => {
  await act(async () => app.unmount());
});

test('opening the sidebar and scanning never adds unchosen books to Library', async () => {
  expect(shows('Your library is empty')).toBe(true);
  expect(native.access).not.toHaveBeenCalled();
  await press('Open menu');
  // Use the sidebar action, not the empty screen's shortcut.
  const menu = app.root.findByProps({ accessibilityViewIsModal: true });
  await act(async () => {
    await menu
      .findByProps({
        accessibilityLabel: 'All Documents',
        accessibilityRole: 'button',
      })
      .props.onPress();
  });
  expect(native.documents).toHaveBeenCalledWith(true);
  expect(shows('North')).toBe(true);
  expect(shows('South')).toBe(true);
  await press('Add North to Library');
  await press('Rescan');
  await press('Open menu');
  await press('Library');
  expect(libraryTitles()).toEqual(['North']);
  await press('Open menu');
  await press('All Documents');
  await press('Remove North from Library');
  expect(shows('North')).toBe(true);
  await press('Open menu');
  await press('Library');
  expect(shows('Your library is empty')).toBe(true);
});

test('returning to All keeps the search controls in place and anchors only deeper rows', async () => {
  rows = [epub, pdf, { ...epub, id: '3' }, { ...pdf, id: '4' }];
  await press('All Documents');
  const list = () => app.root.findByType(FlatList).props;
  const showRow = (index: number) => {
    act(() =>
      list().onViewableItemsChanged({
        viewableItems: [{ index, item: list().data[index] }],
      }),
    );
  };
  expect(list().maintainVisibleContentPosition).toBeUndefined();
  showRow(2);
  expect(list().maintainVisibleContentPosition).toEqual({
    minIndexForVisible: 0,
  });
  showRow(0);
  const input = app.root.findByType(TextInput);
  for (const format of ['EPUB', 'PDF']) {
    await press(format);
    expect(list().data).toEqual(rows.filter(book => book.format === format));
    expect(list().maintainVisibleContentPosition).toBeUndefined();
    await press('All');
    expect(list().data).toEqual(rows);
    expect(list().maintainVisibleContentPosition).toBeUndefined();
    expect(app.root.findByType(TextInput)).toBe(input);
  }
});

test('search and format filters can be combined', async () => {
  await press('All Documents');
  await press('PDF');
  expect(shows('North')).toBe(false);
  expect(shows('South')).toBe(true);
  await act(async () =>
    app.root.findByType(TextInput).props.onChangeText('NORTH'),
  );
  expect(shows('No matching documents.')).toBe(true);
  await press('All');
  expect(shows('North')).toBe(true);
  expect(shows('South')).toBe(false);
});

test('document filters combine with search and folder, cancel keeps the current filters and reset clears them', async () => {
  rows = [
    { ...epub, folder: 'Books', readingStatus: 'reading' },
    { ...epub, id: '3', folder: 'Other', title: 'North 2' },
    { ...pdf, inLibrary: true, folder: 'Books' },
  ];
  await press('All Documents');
  await press('Sort and filter documents');
  await press('Library · Not in Library');
  await press('Reading status · Reading');
  await press('Format · EPUB');
  await press('Folder · All folders');
  await press('Books');
  await press('Apply');
  const list = () => app.root.findByType(FlatList).props.data;
  expect(list()).toEqual([rows[0]]);
  await press('Sort and filter documents');
  await press('Reset');
  await press('Cancel');
  expect(list()).toEqual([rows[0]]);
  await press('Sort and filter documents');
  await press('Reset');
  await press('Apply');
  expect(list()).toEqual(rows);
});

test('without permission, manual selection is available and scanning waits for consent', async () => {
  native.access.mockResolvedValue('settings');
  rows = [];
  const book = { ...epub, bookmark: 'token', format: 'EPUB' as const };
  jest.mocked(importBook).mockImplementation(async (_, save) => {
    await save(book);
    rows = [epub];
    return { status: 'imported', book };
  });
  await press('All Documents');
  expect(native.openAccessSettings).not.toHaveBeenCalled();
  await press('Choose file');
  expect(native.addFile).toHaveBeenCalledWith(
    epub.uri,
    'token',
    'North',
    'EPUB',
  );
  expect(shows('North')).toBe(true);
  await press('Enable discovery');
  expect(native.openAccessSettings).toHaveBeenCalledTimes(1);
  expect(native.documents).not.toHaveBeenCalledWith(true);
  await press('Open menu');
  await press('Library');
  expect(shows('Your library is empty')).toBe(true);
});

test('a failed scan keeps cached books and failed writes leave membership unchanged', async () => {
  native.documents.mockImplementation(async scan => {
    if (scan) throw new Error('Scan stopped');
    return rows;
  });
  await press('All Documents');
  expect(shows('North')).toBe(true);
  expect(shows('Couldn’t update documents. Check access and try again.')).toBe(
    true,
  );
  native.setInLibrary.mockRejectedValueOnce(new Error('Disk full'));
  await press('Add North to Library');
  expect(shows('Couldn’t add the book to Library. Try again.')).toBe(true);
  expect(shows('Book added to Library.')).toBe(false);
  expect(shows('Undo')).toBe(false);
  await press('Open menu');
  await press('Library');
  expect(shows('Your library is empty')).toBe(true);
});

test('Library artwork fills the tile and missing covers reserve the same space', async () => {
  const coverUri = 'file:///cache/north.jpg';
  rows = [
    { ...epub, inLibrary: true, coverUri },
    { ...pdf, inLibrary: true },
  ];
  await press('All Documents');
  await press('Open menu');
  await press('Library');

  const image = app.root
    .findByProps({ accessibilityLabel: 'Open North' })
    .findByType(Image);
  expect(image.props.source.uri).toBe(coverUri);
  expect(image.props.resizeMode).toBe('cover');
  expect(StyleSheet.flatten(image.props.style)).toMatchObject({
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
  });
  const frames = app.root
    .findAllByType(View)
    .filter(
      node => StyleSheet.flatten(node.props.style)?.aspectRatio === 7 / 10,
    );
  expect(frames).toHaveLength(2);
  for (const frame of frames) {
    const style = StyleSheet.flatten(frame.props.style);
    expect(style.width).toBe('100%');
    expect(style.padding).toBeUndefined();
    expect(style.height).toBeUndefined();
  }
  expect(frames[0].findAllByType(Text)).toHaveLength(0);
  expect(frames[1].findByType(Text).props.children).toBe('PDF');
  const options = frames[0].findByProps({
    accessibilityLabel: 'Options for North',
  });
  expect(StyleSheet.flatten(options.props.style)).toMatchObject({
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 48,
    height: 48,
  });
});

test('Library replaces a small cover in place and keeps the preview if an upgrade fails', async () => {
  await press('All Documents');
  await press('Open menu');
  const small = 'file:///cache/cover-1.jpg';
  const large = 'file:///cache/cover-library-v1-1.jpg';
  const fallback = 'file:///cache/cover-2.jpg';
  rows = [
    { ...epub, coverUri: small, inLibrary: true, needsMetadata: true },
    { ...pdf, coverUri: fallback, inLibrary: true, needsMetadata: true },
    { ...epub, id: '3', needsMetadata: true },
  ];
  let finish!: (metadata: { coverUri: string }) => void;
  const upgrade = new Promise(resolve => {
    finish = resolve;
  });
  let secondAttempt!: () => void;
  const attemptedBoth = new Promise<void>(resolve => {
    secondAttempt = resolve;
  });
  native.readMetadata = jest
    .fn()
    .mockReturnValueOnce(upgrade)
    .mockImplementationOnce(async () => {
      secondAttempt();
      throw new Error('Source unavailable');
    });
  const covers = () =>
    app.root
      .findAllByType(Image)
      .filter(image => image.props.resizeMode === 'cover')
      .map(image => image.props.source.uri);
  try {
    await press('Library');
    expect(covers()).toEqual([small, fallback]);
    await act(async () => {
      finish({ coverUri: large });
      await attemptedBoth;
    });
    expect(native.readMetadata.mock.calls).toEqual([[epub.id], [pdf.id]]);
    expect(covers()).toEqual([large, fallback]);
    expect(libraryTitles()).toEqual(['North', 'South']);
    expect(native.setInLibrary).not.toHaveBeenCalled();
  } finally {
    Reflect.deleteProperty(native, 'readMetadata');
  }
});

test('Library shows details and removal only in the three-dot menu', async () => {
  rows = [{ ...epub, author: 'Someone', inLibrary: true, available: false }];
  await press('All Documents');
  await press('Open menu');
  await press('Library');
  expect(shows('North')).toBe(false);
  expect(shows('Someone')).toBe(false);
  expect(shows('Remove from Library')).toBe(false);
  await press('Options for North');
  expect(shows('North')).toBe(true);
  expect(shows('Someone')).toBe(true);
  expect(shows('Access unavailable')).toBe(true);
  expect(shows('Remove from Library')).toBe(true);
  await press('Cancel');
  expect(shows('Remove from Library')).toBe(false);
  await press('Options for North');
  act(() => app.root.findByType(Modal).props.onRequestClose());
  expect(app.root.findAllByType(Modal)).toHaveLength(0);
  expect(native.setInLibrary).not.toHaveBeenCalled();
});

test('Library removal keeps the original document available to add again', async () => {
  await press('All Documents');
  await press('Add North to Library');
  expect(shows('Remove from Library')).toBe(true);
  await press('Open menu');
  await press('Library');
  expect(shows('Remove from Library')).toBe(false);
  native.setInLibrary.mockRejectedValueOnce(new Error('Disk full'));
  await removeFromLibrary('North');
  expect(libraryTitles()).toEqual(['North']);
  expect(shows('Couldn’t remove the book from Library. Try again.')).toBe(true);
  expect(shows('Book removed from Library. Original file unchanged.')).toBe(
    false,
  );
  await removeFromLibrary('North');
  expect(shows('Book removed from Library. Original file unchanged.')).toBe(
    true,
  );
  expect(shows('Couldn’t remove the book from Library. Try again.')).toBe(
    false,
  );
  expect(native.setInLibrary).toHaveBeenLastCalledWith('1', false);
  expect(shows('Your library is empty')).toBe(true);
  await press('All Documents');
  expect(shows('North')).toBe(true);
  await press('Add North to Library');
  expect(rows[0].inLibrary).toBe(true);
});

test('the Library bookmark restores a removal to its original position without reloading', async () => {
  await press('All Documents');
  await press('Add North to Library');
  await press('Add South to Library');
  await press('Open menu');
  await press('Library');
  expect(shows('Undo')).toBe(false);
  native.documents.mockClear();
  await removeFromLibrary('North');
  expect(libraryTitles()).toEqual(['South']);
  expect(
    app.root.findByProps({ accessibilityLabel: 'Undo' }).props
      .accessibilityHint,
  ).toBe('Restore North to Library');
  await press('Undo');
  expect(native.setInLibrary).toHaveBeenLastCalledWith('1', true);
  expect(shows('Action cancelled.')).toBe(true);
  expect(shows('Undo')).toBe(false);
  expect(libraryTitles()).toEqual(['North', 'South']);
  expect(native.documents).not.toHaveBeenCalled();
});

test('Library Undo only restores the latest removal and handles a failed restore', async () => {
  await press('All Documents');
  await press('Add North to Library');
  await press('Add South to Library');
  await press('Open menu');
  await press('Library');
  await removeFromLibrary('North');
  await removeFromLibrary('South');
  expect(shows('Your library is empty')).toBe(true);
  await press('Undo');
  expect(libraryTitles()).toEqual(['South']);
  await removeFromLibrary('South');
  native.setInLibrary.mockRejectedValueOnce(new Error('Disk full'));
  await press('Undo');
  expect(shows('Couldn’t add the book to Library. Try again.')).toBe(true);
  expect(shows('Action cancelled.')).toBe(false);
  expect(shows('Your library is empty')).toBe(true);
  expect(shows('Undo')).toBe(false);
});

test('new builds scan four formats by default and TXT only when chosen', async () => {
  const scan = jest.fn().mockResolvedValue(undefined);
  native.scanFormats = scan;
  try {
    await press('All Documents');
    expect(scan).toHaveBeenCalledWith(['EPUB', 'PDF', 'FB2', 'FB2.ZIP']);
    await press('Open menu');
    await press('Library');
    await press('Open menu');
    await press('Settings');
    const txt = app.root.findByProps({
      accessibilityRole: 'checkbox',
      accessibilityLabel: 'TXT',
    });
    expect(txt.props.accessibilityState.checked).toBe(false);
    await act(async () => txt.props.onPress());
    await press('Save changes');
    await press('All Documents');
    expect(scan).toHaveBeenLastCalledWith([
      'EPUB',
      'PDF',
      'FB2',
      'FB2.ZIP',
      'TXT',
    ]);
  } finally {
    Reflect.deleteProperty(native, 'scanFormats');
  }
});

test('Settings is available only inside the in-window sidebar', async () => {
  expect(shows('Settings')).toBe(false);
  await press('Open menu');
  expect(app.root.findAllByType(Modal)).toHaveLength(0);
  expect(shows('Settings')).toBe(true);
  await press('Settings');
  expect(shows('Save changes')).toBe(true);
});

test('changing membership leaves all other rows in place without a catalog reload', async () => {
  await press('All Documents');
  const list = () => app.root.findByType(FlatList).props;
  const initial = list().data;
  native.documents.mockClear();
  await press('Add North to Library');
  expect(shows('Book added to Library.')).toBe(true);
  expect(list().data[0].inLibrary).toBe(true);
  expect(list().data[1]).toBe(initial[1]);
  await press('Remove North from Library');
  expect(shows('Book added to Library.')).toBe(false);
  expect(shows('Book removed from Library. Original file unchanged.')).toBe(
    true,
  );
  expect(list().data).toEqual(initial);
  expect(native.documents).not.toHaveBeenCalled();
});

test('empty space dismisses a saved change and its bookmark without reversing it', async () => {
  await press('All Documents');
  await press('Add North to Library');
  touchBackground('scroll');
  touchBackground('swipe');
  touchBackground('cancel');
  touchBackground('control');
  expect(shows('Book added to Library.')).toBe(true);
  expect(shows('Undo')).toBe(true);
  dismissNotice();
  expect(shows('Book added to Library.')).toBe(false);
  expect(shows('Undo')).toBe(false);
  expect(rows[0].inLibrary).toBe(true);
  expect(native.setInLibrary).toHaveBeenCalledTimes(1);
});

test('empty space dismisses regular notices, errors and the Undo confirmation on both screens', async () => {
  await press('All Documents');
  native.setInLibrary.mockRejectedValueOnce(new Error('Disk full'));
  await press('Add North to Library');
  expect(shows('Couldn’t add the book to Library. Try again.')).toBe(true);
  dismissNotice();
  expect(shows('Couldn’t add the book to Library. Try again.')).toBe(false);
  await press('Add North to Library');
  await press('Open menu');
  await press('Library');
  await removeFromLibrary('North');
  await press('Undo');
  expect(shows('Action cancelled.')).toBe(true);
  dismissNotice();
  expect(shows('Action cancelled.')).toBe(false);
  expect(libraryTitles()).toEqual(['North']);
  await removeFromLibrary('North');
  dismissNotice();
  expect(shows('Undo')).toBe(false);
  expect(shows('Your library is empty')).toBe(true);
});

test('a new message survives an earlier dismissal animation', async () => {
  await press('All Documents');
  await press('Add North to Library');
  // Deliver the first fade's completion after the next message appears.
  const finishFade = touchBackground();
  await press('Remove North from Library');
  finishFade();
  expect(shows('Book removed from Library. Original file unchanged.')).toBe(
    true,
  );
  expect(shows('Undo')).toBe(true);
});

test('Undo restores only the last saved change, even with a filtered document list', async () => {
  await press('All Documents');
  native.documents.mockClear();
  await press('Add North to Library');
  await press('Add South to Library');
  await press('EPUB');
  expect(shows('South')).toBe(false);
  await press('Undo');
  expect(rows.map(book => book.inLibrary)).toEqual([true, false]);
  expect(shows('Action cancelled.')).toBe(true);
  expect(shows('Undo')).toBe(false);
  await press('Remove North from Library');
  expect(shows('Undo')).toBe(true);
  await act(async () =>
    app.root.findByType(TextInput).props.onChangeText('North'),
  );
  await press('Undo');
  expect(rows[0].inLibrary).toBe(true);
  expect(shows('Action cancelled.')).toBe(true);
  expect(shows('Undo')).toBe(false);
  expect(app.root.findByType(TextInput).props.value).toBe('North');
  expect(app.root.findByType(FlatList).props.data).toEqual([rows[0]]);
  expect(native.documents).not.toHaveBeenCalled();
  expect(native.setInLibrary.mock.calls).toEqual([
    ['1', true],
    ['2', true],
    ['2', false],
    ['1', false],
    ['1', true],
  ]);
});

test('a failed Undo preserves the saved membership and reports the failure', async () => {
  await press('All Documents');
  await press('Add North to Library');
  native.setInLibrary.mockRejectedValueOnce(new Error('Disk full'));
  await press('Undo');
  expect(shows('Couldn’t remove the book from Library. Try again.')).toBe(true);
  expect(shows('Action cancelled.')).toBe(false);
  expect(shows('Undo')).toBe(false);
  expect(app.root.findByType(FlatList).props.data[0].inLibrary).toBe(true);
});

test('success waits for the saved change and repeated additions reset the popup timeout', async () => {
  await press('All Documents');
  let finish!: () => void;
  native.setInLibrary.mockReturnValueOnce(
    new Promise<void>(resolve => {
      finish = resolve;
    }),
  );
  jest.useFakeTimers();
  try {
    await act(async () => {
      app.root
        .findByProps({
          accessibilityLabel: 'Add North to Library',
          accessibilityRole: 'button',
        })
        .props.onPress();
    });
    expect(shows('Book added to Library.')).toBe(false);
    expect(shows('Undo')).toBe(false);
    await act(async () => {
      finish();
    });
    expect(shows('Book added to Library.')).toBe(true);
    expect(shows('Undo')).toBe(true);
    act(() => {
      jest.advanceTimersByTime(3000);
    });
    await press('Add South to Library');
    act(() => {
      jest.advanceTimersByTime(2000);
    });
    expect(shows('Book added to Library.')).toBe(true);
    expect(shows('Undo')).toBe(true);
    act(() => {
      jest.advanceTimersByTime(2500);
    });
    expect(shows('Book added to Library.')).toBe(false);
    expect(shows('Undo')).toBe(false);
  } finally {
    jest.useRealTimers();
  }
});

test('All Documents has the same menu and returns from Settings to the originating screen', async () => {
  await press('All Documents');
  expect(shows('Library')).toBe(false);
  await press('Open menu');
  const menu = app.root.findByProps({ accessibilityViewIsModal: true });
  for (const label of ['Library', 'All Documents', 'Settings']) {
    expect(
      menu.findByProps({
        accessibilityRole: 'button',
        accessibilityLabel: label,
      }),
    ).toBeDefined();
  }
  await press('Settings');
  await press('Cancel');
  expect(shows('All Documents')).toBe(true);
  expect(shows('Library')).toBe(false);
  await press('Open menu');
  await press('Settings');
  await press('Save changes');
  expect(shows('All Documents')).toBe(true);
  await press('Open menu');
  await press('Library');
  expect(shows('Your library is empty')).toBe(true);
});

test('pull-to-refresh shows a circle while rescanning and keeps the filtered rows in place', async () => {
  await press('All Documents');
  await press('PDF');
  const list = () => app.root.findByType(FlatList).props;
  const control = () => list().refreshControl;
  expect(control().type).toBe(RefreshControl);
  expect(control().props.refreshing).toBe(false);
  expect(list().onScrollEndDrag).toBeUndefined();
  expect(list().onTouchEnd).toBeUndefined();
  native.documents.mockClear();
  let finish!: (books: CatalogBook[]) => void;
  native.documents.mockReturnValueOnce(
    new Promise(resolve => {
      finish = resolve;
    }),
  );
  await act(async () => {
    control().props.onRefresh();
    control().props.onRefresh();
  });
  expect(control().props.refreshing).toBe(true);
  expect(native.documents).toHaveBeenCalledTimes(1);
  expect(native.documents).toHaveBeenCalledWith(true);
  expect(list().data).toEqual([pdf]);
  await act(async () => {
    finish([epub, pdf, { ...pdf, id: '3', title: 'Another PDF' }]);
  });
  expect(control().props.refreshing).toBe(false);
  expect(shows('Another PDF')).toBe(true);
  expect(shows('South')).toBe(true);
  expect(shows('North')).toBe(false);
});

test('a failed pull stops the spinner, retains cached rows and permits retry', async () => {
  await press('All Documents');
  const control = () =>
    app.root.findByType(FlatList).props.refreshControl.props;
  native.documents.mockRejectedValueOnce(new Error('Interrupted'));
  await act(async () => {
    await control().onRefresh();
  });
  expect(control().refreshing).toBe(false);
  expect(shows('North')).toBe(true);
  expect(shows('Couldn’t update documents. Check access and try again.')).toBe(
    true,
  );
  native.documents.mockClear();
  await act(async () => {
    await control().onRefresh();
  });
  expect(native.documents).toHaveBeenCalledWith(true);
  expect(shows('Couldn’t update documents. Check access and try again.')).toBe(
    false,
  );
});

test('horizontal swipes add right and remove left without a second toggle or a rescan', async () => {
  rows = [epub];
  const responders = jest.spyOn(PanResponder, 'create');
  const movement = jest.spyOn(Animated.Value.prototype, 'setValue');
  try {
    await press('All Documents');
    native.documents.mockClear();
    async function drag(
      dx: number,
      dy = 0,
      cancel = false,
      hint?: string,
      backTo?: number,
    ) {
      const [handlers] =
        responders.mock.calls[responders.mock.calls.length - 1];
      const event = {} as Parameters<
        NonNullable<typeof handlers.onPanResponderRelease>
      >[0];
      const start = {
        dx: Math.sign(dx) * 10,
        dy,
        numberActiveTouches: 1,
      } as Parameters<NonNullable<typeof handlers.onPanResponderRelease>>[1];
      if (!handlers.onMoveShouldSetPanResponderCapture?.(event, start))
        return false;
      // React Native restarts the movement counter after granting the gesture.
      const gesture = { ...start, dx: dx - start.dx, dy: 0 };
      movement.mockClear();
      act(() => {
        handlers.onPanResponderGrant?.(event, { ...start, dx: 0, dy: 0 });
        handlers.onPanResponderMove?.(event, gesture);
      });
      expect(movement).toHaveBeenCalledWith(dx);
      if (hint) expect(shows(hint)).toBe(true);
      if (backTo !== undefined) {
        gesture.dx = backTo - start.dx;
        act(() => {
          handlers.onPanResponderMove?.(event, gesture);
        });
        expect(movement).toHaveBeenCalledWith(backTo);
      }
      await act(async () => {
        if (cancel) handlers.onPanResponderTerminate?.(event, gesture);
        else handlers.onPanResponderRelease?.(event, gesture);
      });
      return true;
    }
    expect(await drag(25, 85)).toBe(false);
    expect(shows('Add to Library')).toBe(true);
    await drag(24, 0, false, 'Add');
    await drag(320, 0, false, 'Add', 20);
    await drag(55, 0, false, 'Add');
    expect(native.setInLibrary).not.toHaveBeenCalled();
    await drag(90, 2, true, 'Add');
    await drag(-280, 0, false, 'Not added');
    expect(shows('This book isn’t in your Library.')).toBe(true);
    expect(native.setInLibrary).not.toHaveBeenCalled();
    await drag(56, 0, false, 'Add');
    expect(shows('Book added to Library.')).toBe(true);
    expect(shows('Undo')).toBe(true);
    await drag(300, 0, false, 'In Library');
    expect(shows('This book is already in your Library.')).toBe(true);
    expect(shows('Undo')).toBe(false);
    expect(native.setInLibrary).toHaveBeenCalledTimes(1);
    expect(rows[0].inLibrary).toBe(true);
    await drag(-320, 0, false, 'Remove');
    expect(shows('Undo')).toBe(true);
    expect(native.setInLibrary.mock.calls).toEqual([
      ['1', true],
      ['1', false],
    ]);
    expect(native.documents).not.toHaveBeenCalled();
    expect(shows('Book removed from Library. Original file unchanged.')).toBe(
      true,
    );
  } finally {
    movement.mockRestore();
    responders.mockRestore();
  }
});

test('visible EPUBs load first and a late cover preserves membership and the filename search', async () => {
  const foreground = {
    ...epub,
    id: '3',
    title: 'Book-03',
    fileTitle: 'Book-03',
    needsMetadata: true,
  };
  rows = [
    { ...epub, needsMetadata: true },
    pdf,
    foreground,
    { ...epub, id: '4', needsMetadata: true, available: false },
  ];
  const coverUri = 'file:///cache/cover.jpg';
  let finish!: (metadata: {
    title: string;
    author: string;
    coverUri: string;
  }) => void;
  native.readMetadata = jest
    .fn()
    .mockReturnValueOnce(
      new Promise(resolve => {
        finish = resolve;
      }),
    )
    .mockRejectedValueOnce(new Error('Unreadable archive'));
  jest.useFakeTimers();
  try {
    await press('All Documents');
    const list = () => app.root.findByType(FlatList).props;
    act(() => {
      list().onViewableItemsChanged({
        viewableItems: [{ index: 2, item: foreground }],
      });
    });
    await act(async () => {
      jest.advanceTimersByTime(32);
    });
    expect(native.readMetadata.mock.calls).toEqual([['3']]);
    await press('Add Book-03 to Library');
    await act(async () => {
      finish({ title: 'East', author: 'A. Writer', coverUri });
    });
    expect(native.readMetadata.mock.calls).toEqual([['3'], ['1']]);
    expect(list().data.map((row: CatalogBook) => row.id)).toEqual([
      '1',
      '2',
      '3',
      '4',
    ]);
    expect(list().data[2]).toMatchObject({
      title: 'East',
      inLibrary: true,
      coverUri,
    });
    expect(
      app.root
        .findAllByType(Image)
        .some(img => img.props.source.uri === coverUri),
    ).toBe(true);
    for (const query of ['Book-03', 'writer', 'East']) {
      await act(async () =>
        app.root.findByType(TextInput).props.onChangeText(query),
      );
      expect(list().data).toHaveLength(1);
      expect(shows('East')).toBe(true);
    }
  } finally {
    Reflect.deleteProperty(native, 'readMetadata');
    jest.useRealTimers();
  }
});
