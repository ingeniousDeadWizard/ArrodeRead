/**
 * @format
 */

import React from 'react';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import ReactTestRenderer from 'react-test-renderer';
import App from '../App';
import { themes } from '../src/themes';

jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

test('starts in Charcoal and applies each selected theme to the screen', async () => {
  let renderer!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    renderer = ReactTestRenderer.create(<App />);
  });
  const options = () =>
    renderer.root.findAll(
      node =>
        node.props.accessibilityRole === 'radio' &&
        typeof node.props.onPress === 'function',
    );
  const selectedNames = () =>
    options()
      .filter(option => option.props.accessibilityState.checked)
      .map(option => option.props.accessibilityLabel);

  expect(selectedNames()).toEqual(['Charcoal']);
  for (const theme of themes) {
    const button = renderer.root.findByProps({
      accessibilityRole: 'radio',
      accessibilityLabel: theme.name,
    });
    await ReactTestRenderer.act(async () => {
      button.props.onPress();
    });
    expect(selectedNames()).toEqual([theme.name]);
    const screen = renderer.root.findByType(SafeAreaView);
    const title = renderer.root.findByProps({ accessibilityRole: 'header' });
    expect(StyleSheet.flatten(screen.props.style).backgroundColor).toBe(
      theme.background,
    );
    expect(StyleSheet.flatten(title.props.style).color).toBe(theme.accent);
  }
  await ReactTestRenderer.act(async () => renderer.unmount());
});
