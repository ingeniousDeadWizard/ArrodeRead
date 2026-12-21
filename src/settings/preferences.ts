import { createAsyncStorage } from '@react-native-async-storage/async-storage';
import { themes, type Theme } from '../theme/themes';
import { formats, type Format } from '../documents/formats';

export type ReadingLayout = 'focus' | 'recent';

export type Preferences = {
  theme: Theme;
  layout: ReadingLayout;
  matchAppIcon?: boolean;
  discovery?: Format[];
};

const storage = createAsyncStorage('preferences');

export async function loadPreferences(): Promise<Preferences | undefined> {
  const { themeId, readingLayout, discoveryFormats, matchAppIcon } =
    await storage.getMany([
      'themeId',
      'readingLayout',
      'discoveryFormats',
      'matchAppIcon',
    ]);
  const theme = themes.find(option => option.id === themeId);
  if (!theme) {
    return undefined;
  }

  const enabled = discoveryFormats?.split(',');
  return {
    theme,
    layout: readingLayout === 'recent' ? 'recent' : 'focus',
    matchAppIcon: matchAppIcon !== 'false',
    discovery: enabled
      ? formats.filter(format => enabled.includes(format))
      : undefined,
  };
}

export function savePreferences({
  theme,
  layout,
  discovery,
  matchAppIcon = true,
}: Preferences): Promise<void> {
  return storage.setMany({
    themeId: theme.id,
    readingLayout: layout,
    matchAppIcon: String(matchAppIcon),
    ...(discovery && { discoveryFormats: discovery.join(',') }),
  });
}
