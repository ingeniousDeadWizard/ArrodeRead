import React from 'react';
import {
  AccessibilityInfo,
  Alert,
  Animated,
  BackHandler,
  Image,
  Modal,
  PanResponder,
  StyleSheet,
  Switch,
  Text,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { createAsyncStorage } from '@react-native-async-storage/async-storage';
import App from '../App';
import { addFirstBook } from '../src/onboarding/addFirstBook';
import { parseReaderSettings } from '../src/reader/preferences';
import launcherIcon from '../src/settings/NativeLauncherIcon';
import { LibraryScreen } from '../src/library/LibraryScreen';
import { BookCover } from '../src/library/BookCover';
import { SelectedBooks } from '../src/library/SelectedBooks';
import { ThemePicker } from '../src/theme/ThemePicker';
import { defaultTheme, themes } from '../src/theme/themes';

jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

jest.mock('@react-native-async-storage/async-storage', () => {
  const storage = { getMany: jest.fn(), setMany: jest.fn() };
  return { createAsyncStorage: () => storage };
});

jest.mock('../src/onboarding/addFirstBook', () => ({
  addFirstBook: jest.fn(),
}));

jest.mock('../src/settings/NativeLauncherIcon', () => ({
  setIcon: jest.fn().mockResolvedValue(undefined),
}));

const setIcon = jest.mocked(launcherIcon!.setIcon);
const storage = jest.mocked(createAsyncStorage('preferences'));
let renderer: ReactTestRenderer.ReactTestRenderer;

beforeEach(() => {
  jest.restoreAllMocks();
  jest.clearAllMocks();
  storage.getMany.mockResolvedValue({});
  storage.setMany.mockResolvedValue(undefined);
});

async function launch() {
  await act(async () => {
    renderer = ReactTestRenderer.create(<App />);
  });
}

afterEach(async () => {
  await act(async () => renderer.unmount());
});

function heading() {
  return renderer.root.findAllByProps({ accessibilityRole: 'header' })[0].props
    .children;
}

function background() {
  return StyleSheet.flatten(renderer.root.findByType(SafeAreaView).props.style)
    .backgroundColor;
}

function logoColor() {
  const logo = renderer.root.findByProps({ accessibilityLabel: 'ArrodeRead' });
  return StyleSheet.flatten(logo.props.style).tintColor;
}

async function press(label: string, role = 'button') {
  const control = renderer.root.findByProps({
    accessibilityRole: role,
    accessibilityLabel: label,
  });
  await act(async () => {
    await control.props.onPress();
  });
}

test('first launch uses Lavender and previews the logo in every theme', async () => {
  await launch();
  expect(heading()).toBe('Welcome, dear reader.');
  expect(background()).toBe('#19191B');
  expect(logoColor()).toBe('#BDAEFF');
  const logo = renderer.root.findByProps({ accessibilityLabel: 'ArrodeRead' });
  expect(StyleSheet.flatten(logo.props.style)).toMatchObject({
    width: 156,
    height: 104,
  });
  await press('Get Started');
  expect(heading()).toBe('Make it yours');
  expect(background()).toBe(defaultTheme.background);
  for (const theme of themes) {
    await press(theme.name, 'radio');
    expect(background()).toBe(theme.background);
    expect(logoColor()).toBe(theme.accent);
    const selected = renderer.root
      .findByType(ThemePicker)
      .findAll(
        node =>
          node.props.accessibilityRole === 'radio' &&
          typeof node.props.onPress === 'function' &&
          node.props.accessibilityState.checked,
      );
    expect(selected.map(node => node.props.accessibilityLabel)).toEqual([
      theme.name,
    ]);
  }
  expect(setIcon).not.toHaveBeenCalled();
  await press('Back');
  expect(heading()).toBe('Welcome, dear reader.');
  expect(storage.setMany).not.toHaveBeenCalled();
});

test('reading preview follows the selected style, survives Back and saves only at the end', async () => {
  const listener = jest.spyOn(BackHandler, 'addEventListener');
  await launch();
  await press('Get Started');
  await press('Teal', 'radio');
  await press('Continue');
  expect(heading()).toBe('Find your reading comfort');
  await press('Page color Paper', 'radio');
  await press('Typeface Serif', 'radio');
  await press('Increase font size');
  const sample = () =>
    StyleSheet.flatten(
      renderer.root
        .findAllByType(Text)
        .find(
          node =>
            node.props.children ===
            'The rain had stopped. She turned the page.',
        )!.props.style,
    );
  expect(sample()).toMatchObject({
    fontSize: 21,
    fontFamily: 'serif',
    color: '#3E3026',
  });
  await press('Continue');
  expect(heading()).toBe('Your library awaits');
  act(() => {
    listener.mock.calls[listener.mock.calls.length - 1][1]({
      type: 'hardwareBackPress',
      timeStamp: 1,
    });
  });
  expect(heading()).toBe('Find your reading comfort');
  expect(sample().fontSize).toBe(21);
  await press('Back');
  expect(logoColor()).toBe('#59D6C3');
  await press('Continue');
  await press('Continue');
  expect(storage.setMany).not.toHaveBeenCalled();
  expect(setIcon).not.toHaveBeenCalled();
  storage.getMany.mockResolvedValueOnce({
    preferences: JSON.stringify({ brightness: 0.7 }),
  });
  await press('Explore Library');
  expect(heading()).toBe('Library');
  expect(addFirstBook).not.toHaveBeenCalled();
  expect(
    parseReaderSettings(storage.setMany.mock.calls[0][0].preferences),
  ).toMatchObject({
    palette: 'Paper',
    font: 'serif',
    size: 21,
    brightness: 0.7,
  });
  expect(setIcon).toHaveBeenCalledWith('teal');
});

test('Skip discards preview changes and cancelled or failed picks leave setup open', async () => {
  await launch();
  await press('Get Started');
  await press('Continue');
  await press('Increase font size');
  await press('Skip');
  jest
    .mocked(addFirstBook)
    .mockResolvedValueOnce({ added: false, message: '' })
    .mockResolvedValueOnce({ added: false, message: 'Choose another book.' })
    .mockResolvedValueOnce({ added: true, message: '' });
  await press('Add your first book');
  expect(heading()).toBe('Your library awaits');
  expect(
    renderer.root.findAllByProps({ accessibilityRole: 'alert' }),
  ).toHaveLength(0);
  await press('Add your first book');
  expect(hasText('Choose another book.')).toBe(true);
  expect(storage.setMany).not.toHaveBeenCalled();
  await press('Add your first book');
  expect(heading()).toBe('Library');
  expect(storage.setMany).toHaveBeenCalledTimes(1);
  expect(storage.setMany).toHaveBeenCalledWith(
    expect.objectContaining({ themeId: 'lavender' }),
  );
});

test('reduced motion skips logo and screen transitions', async () => {
  jest
    .spyOn(AccessibilityInfo, 'isReduceMotionEnabled')
    .mockResolvedValue(true);
  const timing = jest.spyOn(Animated, 'timing');
  await launch();
  await press('Get Started');
  await press('Continue');
  expect(heading()).toBe('Find your reading comfort');
  expect(timing).not.toHaveBeenCalled();
});

function previewBooks() {
  return renderer.root
    .findByProps({ testID: 'reading-layout-preview' })
    .findAllByType(BookCover)
    .map(cover => cover.props.book.title);
}

test('the optional tour uses the draft style and keeps practice separate from setup', async () => {
  await launch();
  await press('Get Started');
  await press('Teal', 'radio');
  await press('Continue');
  await press('Page color Paper', 'radio');
  await press('Typeface Serif', 'radio');
  await press('Continue');
  const tour = renderer.root.findByProps({ accessibilityLabel: 'Quick tour' });
  const covers = tour.findAllByType(Image).map(item => item.props.source);
  expect(covers).toEqual(
    expect.arrayContaining([
      require('../assets/images/time-machine.png'),
      require('../assets/images/secret-garden.png'),
      require('../assets/images/moby-dick.png'),
    ]),
  );
  await press('Quick tour');
  expect(hasText('All Documents')).toBe(true);
  await press('Add The Time Machine to Library');
  await press('View Library');
  await press('Sort and layout');
  await press('3 per row');
  await press('Apply');
  expect(
    renderer.root
      .findAllByType(SelectedBooks)
      .map(row => row.props.books.length),
  ).toEqual([3, 1]);
  await press('Sort and layout');
  await press('1 per row');
  await press('Apply');
  expect(renderer.root.findAllByType(SelectedBooks)).toHaveLength(4);
  await press('Options for The Time Machine');
  await press('Add to Bookshelf');
  await press('Add to Classics');
  expect(hasText('The Time Machine added to Classics.')).toBe(true);
  await press('Options for The Time Machine');
  await press('Add to Favorites');
  await press('Open The Time Machine');
  expect(hasText('In your own books')).toBe(true);
  const tips = renderer.root
    .findAllByType(Text)
    .map(node => node.props.children)
    .join(' ');
  expect(tips).toContain('under Quotes');
  expect(tips).toContain('Draw to sketch');
  expect(tips).toContain('bookmarks under Chapters or Pages');
  const sample = renderer.root
    .findAllByType(Text)
    .find(node =>
      String(node.props.children).startsWith('The clock struck twelve'),
    );
  expect(StyleSheet.flatten(sample?.props.style)).toMatchObject({
    fontFamily: 'serif',
    color: '#3E3026',
  });
  await press('Show reading controls');
  await press('Add bookmark');
  await press('Hide reading controls');
  await press('Show reading controls');
  await press('Close sample book');
  expect(hasText('Continue Reading')).toBe(true);
  expect(previewBooks()).toEqual(['The Time Machine']);
  await press('Three books', 'radio');
  expect(previewBooks()).toEqual([
    'The Time Machine',
    'The Secret Garden',
    'Moby-Dick',
  ]);
  await press('Resume The Time Machine');
  await press('Remove bookmark');
  await press('Preview Continue Reading');
  await press('Resume The Secret Garden');
  await press('Preview Continue Reading');
  expect(previewBooks()).toEqual([
    'The Secret Garden',
    'The Time Machine',
    'Moby-Dick',
  ]);
  await press('Finish tour');
  expect(heading()).toBe('Your library awaits');
  expect(background()).toBe('#0C262B');
  expect(storage.setMany).not.toHaveBeenCalled();
  expect(addFirstBook).not.toHaveBeenCalled();
  expect(setIcon).not.toHaveBeenCalled();
  await press('Explore Library');
  expect(heading()).toBe('Library');
  expect(storage.setMany).toHaveBeenCalledWith(
    expect.objectContaining({ readingLayout: 'focus' }),
  );
  expect(setIcon).toHaveBeenCalledWith('teal');
});

test('a real document swipe adds a sample, and Android Back and Skip discard the tour', async () => {
  await launch();
  await press('Get Started');
  await press('Continue');
  await press('Skip');
  const responders = jest.spyOn(PanResponder, 'create');
  await press('Quick tour');
  const [handlers] = responders.mock.calls[0];
  const event = {} as Parameters<
    NonNullable<typeof handlers.onPanResponderRelease>
  >[0];
  const gesture = { dx: 12, dy: 1, numberActiveTouches: 1 } as Parameters<
    NonNullable<typeof handlers.onPanResponderRelease>
  >[1];
  act(() => {
    expect(handlers.onMoveShouldSetPanResponderCapture?.(event, gesture)).toBe(
      true,
    );
    handlers.onPanResponderGrant?.(event, { ...gesture, dx: 0 });
    handlers.onPanResponderRelease?.(event, { ...gesture, dx: 80 });
  });
  await press('View Library');
  await press('Open The Time Machine');
  const back = () =>
    act(() => renderer.root.findByType(Modal).props.onRequestClose());
  back();
  expect(hasText('Your Library')).toBe(true);
  back();
  await press('Remove The Time Machine from Library');
  await press('Add Moby-Dick to Library');
  await press('Skip tour');
  await press('Quick tour');
  await press('Add Moby-Dick to Library');
  back();
  expect(renderer.root.findAllByType(Modal)).toHaveLength(0);
  expect(heading()).toBe('Your library awaits');
  await press('Explore Library');
  expect(storage.setMany).toHaveBeenCalledTimes(1);
  expect(addFirstBook).not.toHaveBeenCalled();
});

test('Settings can replay the tour without losing edits or writing reader settings', async () => {
  storage.getMany.mockResolvedValue({
    themeId: 'mono',
    preferences: JSON.stringify({ size: 24, font: 'monospace' }),
  });
  await launch();
  await press('Open menu');
  await press('Settings');
  await press('Paper', 'radio');
  await press('Three books', 'radio');
  await press('Quick tour');
  await press('View Library');
  await press('Open Jane Eyre');
  const paragraph = renderer.root
    .findAllByType(Text)
    .find(node =>
      String(node.props.children).startsWith('The letter was still'),
    );
  expect(StyleSheet.flatten(paragraph?.props.style)).toMatchObject({
    fontFamily: 'monospace',
    fontSize: 24,
  });
  await press('Show reading controls');
  await press('Add bookmark');
  await press('Skip tour');
  expect(heading()).toBe('Settings');
  expect(background()).toBe('#F7EFDF');
  expect(storage.setMany).not.toHaveBeenCalled();
  expect(setIcon.mock.calls).toEqual([['mono']]);
  await press('Save changes');
  expect(storage.setMany).toHaveBeenCalledWith(
    expect.objectContaining({
      themeId: 'paper',
      readingLayout: 'recent',
    }),
  );
});

test('a saved Charcoal choice keeps the orange logo when previewing and canceling', async () => {
  storage.getMany.mockResolvedValue({ themeId: 'charcoal' });
  await launch();
  expect(heading()).toBe('Library');
  await press('Open menu');
  await press('Settings');
  expect(logoColor()).toBe('#FF9800');
  await press('Midnight', 'radio');
  expect(background()).toBe('#0D0226');
  expect(logoColor()).toBe('#B6AAFF');
  await press('Cancel');
  await press('Open menu');
  await press('Settings');
  expect(logoColor()).toBe('#FF9800');
  expect(storage.setMany).not.toHaveBeenCalled();
});

test('setup keeps advanced settings out of the theme step and starts with one book', async () => {
  await launch();
  await press('Get Started');
  expect(hasText('Choose a theme')).toBe(true);
  expect(renderer.root.findAllByType(Switch)).toHaveLength(0);
  expect(hasText('Continue Reading')).toBe(false);
  expect(hasText('One book')).toBe(false);
  expect(hasText('Three books')).toBe(false);
  await press('Continue');
  await press('Skip');
  await press('Explore Library');
  expect(hasText('Continue Reading')).toBe(true);
  expect(recentLabels()).toEqual([]);
  await press('Open menu');
  await press('Settings');
  expect(hasText('Three books')).toBe(true);
  const oneBook = renderer.root.findByProps({
    accessibilityRole: 'radio',
    accessibilityLabel: 'One book',
  });
  expect(oneBook.props.accessibilityState.checked).toBe(true);
});

test('a confirmed theme survives a restart and skips setup', async () => {
  await launch();
  await press('Get Started');
  await press('Paper', 'radio');
  await press('Continue');
  await press('Skip');
  await press('Explore Library');
  expect(heading()).toBe('Library');
  expect(storage.setMany).toHaveBeenCalledWith({
    matchAppIcon: 'true',
    themeId: 'paper',
    readingLayout: 'focus',
  });
  expect(setIcon).toHaveBeenCalledWith('paper');
  const paper = background();
  await act(async () => renderer.unmount());
  storage.getMany.mockResolvedValue({ themeId: 'paper' });
  await launch();
  expect(storage.getMany).toHaveBeenCalledWith([
    'themeId',
    'readingLayout',
    'discoveryFormats',
    'matchAppIcon',
  ]);
  expect(heading()).toBe('Library');
  expect(background()).toBe(paper);
});

test('changing settings supports cancel and save', async () => {
  storage.getMany.mockResolvedValue({ themeId: 'mono' });
  await launch();
  const original = background();
  await press('Open menu');
  await press('Settings');
  await press('Teal', 'radio');
  await press('Cancel');
  expect(heading()).toBe('Library');
  expect(background()).toBe(original);
  expect(setIcon.mock.calls).toEqual([['mono']]);
  expect(storage.setMany).not.toHaveBeenCalled();
  await press('Open menu');
  await press('Settings');
  await press('Teal', 'radio');
  await press('Save changes');
  expect(storage.setMany).toHaveBeenCalledWith({
    matchAppIcon: 'true',
    themeId: 'teal',
    readingLayout: 'focus',
  });
  expect(heading()).toBe('Library');
  expect(background()).not.toBe(original);
  expect(setIcon.mock.calls).toEqual([['mono'], ['teal']]);
});

test('turning off icon matching keeps the chosen theme and restores Lavender on restart', async () => {
  storage.getMany.mockResolvedValue({ themeId: 'teal' });
  await launch();
  await press('Open menu');
  await press('Settings');
  const toggle = renderer.root.findByType(Switch);
  expect(toggle.props.value).toBe(true);
  await act(async () => toggle.props.onValueChange(false));
  expect(setIcon.mock.calls).toEqual([['teal']]);
  await press('Save changes');
  expect(storage.setMany).toHaveBeenCalledWith({
    themeId: 'teal',
    readingLayout: 'focus',
    matchAppIcon: 'false',
  });
  expect(setIcon).toHaveBeenLastCalledWith('lavender');
  const teal = background();
  await act(async () => renderer.unmount());
  storage.getMany.mockResolvedValue({ themeId: 'teal', matchAppIcon: 'false' });
  await launch();
  expect(background()).toBe(teal);
  expect(setIcon.mock.calls).toEqual([['teal'], ['lavender'], ['lavender']]);
  await press('Open menu');
  await press('Settings');
  expect(renderer.root.findByType(Switch).props.value).toBe(false);
});

test('an Android icon error keeps the saved theme and retries on launch', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  setIcon.mockRejectedValueOnce(new Error('Icon unavailable'));
  await launch();
  await press('Get Started');
  await press('Midnight', 'radio');
  await press('Continue');
  await press('Skip');
  await press('Explore Library');
  expect(heading()).toBe('Library');
  expect(alert).toHaveBeenCalledWith(
    'Couldn’t update the app icon',
    expect.stringContaining('saved'),
  );
  expect(
    renderer.root.findAllByProps({ accessibilityRole: 'alert' }),
  ).toHaveLength(0);
  await act(async () => renderer.unmount());
  storage.getMany.mockResolvedValue({ themeId: 'midnight' });
  await launch();
  expect(setIcon.mock.calls).toEqual([['midnight'], ['midnight']]);
});

test('an unknown saved ID lets the reader start over with Lavender', async () => {
  storage.getMany.mockResolvedValue({ themeId: 'removed' });
  await launch();
  expect(heading()).toBe('Welcome, dear reader.');
  await press('Get Started');
  await press('Continue');
  await press('Skip');
  await press('Explore Library');
  expect(storage.setMany).toHaveBeenCalledWith({
    matchAppIcon: 'true',
    themeId: 'lavender',
    readingLayout: 'focus',
  });
});

test('storage failure allows temporary use and a later retry', async () => {
  storage.getMany.mockRejectedValueOnce(new Error('Cannot read'));
  storage.setMany.mockRejectedValueOnce(new Error('Cannot write'));
  await launch();
  await press('Get Started');
  await press('Continue');
  await press('Skip');
  await press('Explore Library');
  expect(heading()).toBe('Library');
  expect(
    renderer.root.findByProps({ accessibilityRole: 'alert' }).props.children,
  ).toContain('session');
  expect(setIcon).not.toHaveBeenCalled();
  await press('Open menu');
  await press('Settings');
  await press('Save changes');
  expect(
    renderer.root.findAllByProps({ accessibilityRole: 'alert' }),
  ).toHaveLength(0);
});

function hasText(text: string) {
  return renderer.root
    .findAllByType(Text)
    .some(node => node.props.children === text);
}

function recentLabels() {
  return renderer.root
    .findAll(
      node =>
        node.props.accessibilityRole === 'button' &&
        typeof node.props.onPress === 'function' &&
        node.props.accessibilityLabel?.endsWith('% read'),
      { deep: false },
    )
    .map(node => node.props.accessibilityLabel);
}

test('one book is the default and changing layout preserves recent selections', async () => {
  storage.getMany.mockResolvedValue({ themeId: 'mono' });
  await launch();
  expect(hasText('Favorites')).toBe(true);
  expect(hasText('Classics')).toBe(true);
  expect(recentLabels()).toEqual([]);
  await press('Jane Eyre by Charlotte Brontë');
  await press('Open menu');
  await press('Settings');
  expect(previewBooks()).toEqual(['The Time Machine']);
  expect(hasText('H. G. Wells')).toBe(true);
  await press('Three books', 'radio');
  expect(previewBooks()).toEqual([
    'The Time Machine',
    'The Secret Garden',
    'Moby-Dick',
  ]);
  expect(hasText('H. G. Wells')).toBe(false);
  await press('Cancel');
  expect(recentLabels()).toEqual([]);
  expect(storage.setMany).not.toHaveBeenCalled();
  await press('Open menu');
  await press('Settings');
  await press('Three books', 'radio');
  await press('Save changes');
  expect(storage.setMany).toHaveBeenCalledWith({
    matchAppIcon: 'true',
    themeId: 'mono',
    readingLayout: 'recent',
  });
  expect(recentLabels()).toEqual([
    'Jane Eyre, 1% read',
    'The Time Machine, 42% read',
    'The Secret Garden, 18% read',
  ]);
  await press('The Secret Garden, 18% read');
  expect(recentLabels()).toEqual([
    'The Secret Garden, 18% read',
    'Jane Eyre, 1% read',
    'The Time Machine, 42% read',
  ]);
});

test('restores the recent row and can switch back to a single book', async () => {
  storage.getMany.mockResolvedValue({
    themeId: 'paper',
    readingLayout: 'recent',
  });
  await launch();
  expect(recentLabels()).toHaveLength(3);
  await press('Open menu');
  await press('Settings');
  await press('One book', 'radio');
  await press('Save changes');
  expect(storage.setMany).toHaveBeenCalledWith({
    matchAppIcon: 'true',
    themeId: 'paper',
    readingLayout: 'focus',
  });
  expect(recentLabels()).toEqual([]);
  expect(hasText('Continue Reading')).toBe(true);
});

test('an empty library has neither samples nor a Continue Reading section', async () => {
  await act(async () => {
    renderer = ReactTestRenderer.create(
      <LibraryScreen
        preferences={{ theme: defaultTheme, layout: 'focus' }}
        shelves={[]}
        recent={[]}
        onSelect={jest.fn()}
        onSettings={jest.fn()}
        onDocuments={jest.fn()}
        temporary={false}
      />,
    );
  });
  expect(hasText('Your library is empty')).toBe(true);
  expect(hasText('Continue Reading')).toBe(false);
});
