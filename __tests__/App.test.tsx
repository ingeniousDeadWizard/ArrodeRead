import React from 'react';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { createAsyncStorage } from '@react-native-async-storage/async-storage';
import App from '../App';
import { defaultTheme, themes } from '../src/theme/themes';

jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

jest.mock('@react-native-async-storage/async-storage', () => {
  const storage = { getItem: jest.fn(), setItem: jest.fn() };
  return { createAsyncStorage: () => storage };
});

const storage = jest.mocked(createAsyncStorage('preferences'));
let renderer: ReactTestRenderer.ReactTestRenderer;

beforeEach(() => {
  jest.resetAllMocks();
  storage.getItem.mockResolvedValue(null);
  storage.setItem.mockResolvedValue(undefined);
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
  return renderer.root.findByProps({ accessibilityRole: 'header' }).props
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

test('first launch uses Mono and previews the logo in every theme', async () => {
  await launch();
  expect(heading()).toBe('Welcome, dear reader.');
  expect(background()).toBe('#000000');
  expect(logoColor()).toBe('#FFFFFF');
  const logo = renderer.root.findByProps({ accessibilityLabel: 'ArrodeRead' });
  expect(StyleSheet.flatten(logo.props.style)).toMatchObject({
    width: 156,
    height: 104,
  });
  await press('Get Started');
  expect(heading()).toBe('Settings');
  expect(background()).toBe(defaultTheme.background);
  for (const theme of themes) {
    await press(theme.name, 'radio');
    expect(background()).toBe(theme.background);
    expect(logoColor()).toBe(theme.accent);
    const selected = renderer.root.findAll(
      node =>
        node.props.accessibilityRole === 'radio' &&
        typeof node.props.onPress === 'function' &&
        node.props.accessibilityState.checked,
    );
    expect(selected.map(node => node.props.accessibilityLabel)).toEqual([
      theme.name,
    ]);
  }
  await press('Back');
  expect(heading()).toBe('Welcome, dear reader.');
  expect(storage.setItem).not.toHaveBeenCalled();
});

test('a saved Charcoal choice keeps the orange logo when previewing and canceling', async () => {
  storage.getItem.mockResolvedValue('charcoal');
  await launch();
  expect(heading()).toBe('Library');
  expect(logoColor()).toBe('#FF9800');
  await press('Settings');
  await press('Midnight', 'radio');
  expect(background()).toBe('#0D0226');
  expect(logoColor()).toBe('#B6AAFF');
  await press('Cancel');
  expect(logoColor()).toBe('#FF9800');
  expect(storage.setItem).not.toHaveBeenCalled();
});

test('a confirmed theme survives a restart and skips setup', async () => {
  await launch();
  await press('Get Started');
  await press('Paper', 'radio');
  await press('Open Library');
  expect(heading()).toBe('Library');
  expect(storage.setItem).toHaveBeenCalledWith('themeId', 'paper');
  const paper = background();
  await act(async () => renderer.unmount());
  storage.getItem.mockResolvedValue('paper');
  await launch();
  expect(storage.getItem).toHaveBeenCalledWith('themeId');
  expect(heading()).toBe('Library');
  expect(background()).toBe(paper);
});

test('changing settings supports cancel and save', async () => {
  storage.getItem.mockResolvedValue('mono');
  await launch();
  const original = background();
  await press('Settings');
  await press('Teal', 'radio');
  await press('Cancel');
  expect(heading()).toBe('Library');
  expect(background()).toBe(original);
  expect(storage.setItem).not.toHaveBeenCalled();
  await press('Settings');
  await press('Teal', 'radio');
  await press('Save changes');
  expect(storage.setItem).toHaveBeenCalledWith('themeId', 'teal');
  expect(heading()).toBe('Library');
  expect(background()).not.toBe(original);
});

test('an unknown saved ID lets the reader start over with Mono', async () => {
  storage.getItem.mockResolvedValue('removed');
  await launch();
  expect(heading()).toBe('Welcome, dear reader.');
  await press('Get Started');
  await press('Open Library');
  expect(storage.setItem).toHaveBeenCalledWith('themeId', 'mono');
});

test('storage failure allows temporary use and a later retry', async () => {
  storage.getItem.mockRejectedValueOnce(new Error('Cannot read'));
  storage.setItem.mockRejectedValueOnce(new Error('Cannot write'));
  await launch();
  await press('Get Started');
  await press('Open Library');
  expect(heading()).toBe('Library');
  expect(
    renderer.root.findByProps({ accessibilityRole: 'alert' }).props.children,
  ).toContain('session');
  await press('Settings');
  await press('Save changes');
  expect(
    renderer.root.findAllByProps({ accessibilityRole: 'alert' }),
  ).toHaveLength(0);
});
