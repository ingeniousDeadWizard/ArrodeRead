import { createAsyncStorage } from '@react-native-async-storage/async-storage';
import { themes, type Theme } from '../theme/themes';
import { formats, type Format } from '../documents/formats';

export type ReadingLayout = 'focus' | 'recent';

export type Preferences = {
  theme: Theme;
  layout: ReadingLayout;
  discovery?: Format[];
};

const storage = createAsyncStorage('preferences');

export async function loadPreferences(): Promise<Preferences | undefined> {
  const { themeId, readingLayout, discoveryFormats } = await storage.getMany([
    'themeId',
    'readingLayout',
    'discoveryFormats',
  ]);
  const theme = themes.find(option => option.id === themeId);
  if (!theme) {
    return undefined;
  }

  const enabled = discoveryFormats?.split(',');
  return {
    theme,
    layout: readingLayout === 'recent' ? 'recent' : 'focus',
    discovery: enabled
      ? formats.filter(format => enabled.includes(format))
      : undefined,
  };
}

export function savePreferences({
  theme,
  layout,
  discovery,
}: Preferences): Promise<void> {
  return storage.setMany({
    themeId: theme.id,
    readingLayout: layout,
    ...(discovery && { discoveryFormats: discovery.join(',') }),
  });
}
