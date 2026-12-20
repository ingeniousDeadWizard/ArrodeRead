import { createAsyncStorage } from '@react-native-async-storage/async-storage';
import { themes, type Theme } from './themes';

const preferences = createAsyncStorage('preferences');
const themeKey = 'themeId';

export async function loadTheme(): Promise<Theme | undefined> {
  const id = await preferences.getItem(themeKey);
  return themes.find(theme => theme.id === id);
}

export function saveTheme(theme: Theme): Promise<void> {
  return preferences.setItem(themeKey, theme.id);
}
