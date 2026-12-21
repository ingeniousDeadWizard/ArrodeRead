import { FlatList, Modal, RefreshControl, Text, TextInput } from 'react-native';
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

async function press(label: string) {
  const button = app.root.findByProps({
    accessibilityRole: 'button',
    accessibilityLabel: label,
  });
  await act(async () => {
    await button.props.onPress();
  });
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
  expect(shows('North')).toBe(true);
  expect(shows('South')).toBe(false);
  await press('Open menu');
  await press('All Documents');
  await press('Remove North from Library');
  expect(shows('North')).toBe(true);
  await press('Open menu');
  await press('Library');
  expect(shows('Your library is empty')).toBe(true);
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
  await press('Open menu');
  await press('Library');
  expect(shows('Your library is empty')).toBe(true);
});

test('Library removal keeps the original document available to add again', async () => {
  await press('All Documents');
  await press('Add North to Library');
  expect(shows('Remove from Library')).toBe(true);
  await press('Open menu');
  await press('Library');
  expect(shows('Remove from Library')).toBe(true);
  native.setInLibrary.mockRejectedValueOnce(new Error('Disk full'));
  await press('Remove North from Library');
  expect(shows('North')).toBe(true);
  expect(shows('Couldn’t remove the book from Library. Try again.')).toBe(true);
  expect(shows('Book removed from Library. Original file unchanged.')).toBe(
    false,
  );
  await press('Remove North from Library');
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
    await act(async () => {
      finish();
    });
    expect(shows('Book added to Library.')).toBe(true);
    act(() => {
      jest.advanceTimersByTime(3000);
    });
    await press('Add South to Library');
    act(() => {
      jest.advanceTimersByTime(2000);
    });
    expect(shows('Book added to Library.')).toBe(true);
    act(() => {
      jest.advanceTimersByTime(2500);
    });
    expect(shows('Book added to Library.')).toBe(false);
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
