import { fromHex, toHex } from '../src/reader/color';
import {
  defaults,
  fontNames,
  pagePresets,
  paletteNames,
  parseReaderSettings,
  readable,
} from '../src/reader/preferences';

jest.mock('@react-native-async-storage/async-storage', () => ({
  createAsyncStorage: () => ({}),
}));

test('reader presets preserve their saved names and use contrasting ink and paper', () => {
  for (const { paper, ink } of Object.values(pagePresets))
    expect(readable(paper, ink)).toBe(true);
  for (const palette of paletteNames) {
    expect(
      parseReaderSettings(JSON.stringify({ ...defaults, palette })).palette,
    ).toBe(palette);
  }
  for (const font of fontNames) {
    expect(
      parseReaderSettings(JSON.stringify({ ...defaults, font })).font,
    ).toBe(font);
  }
});

test('picker colors round-trip exactly through the existing hex preferences', () => {
  for (const hex of [
    '#FAF3DF',
    '#302519',
    '#121212',
    '#000000',
    '#FFFFFF',
    '#F85680',
    '#00FF00',
    '#12B8FF',
    '#472EC1',
    '#F3BA01',
  ]) {
    expect(toHex(fromHex(hex))).toBe(hex);
  }
  expect(toHex({ hue: 360, saturation: 1, value: 1 })).toBe('#FF0000');
  expect(toHex({ hue: 180, saturation: 1, value: 1 })).toBe('#00FFFF');
  const blue = fromHex('#0000FF');
  expect(fromHex('#AAAAAA', blue)).toMatchObject({ hue: 240, saturation: 0 });
  expect(fromHex('#000000', blue)).toEqual({ ...blue, value: 0 });
});
