import { Image } from 'react-native';
import type { Theme } from '../theme/themes';

// Metro needs static paths. The shades are encoded in each image's opacity.
const artwork = {
  brightness: require('../../assets/icons/brightness.png'),
  quotes: require('../../assets/icons/quotes.png'),
  bookmark: require('../../assets/icons/bookmark.png'),
  marked: require('../../assets/icons/marked.png'),
  pen: require('../../assets/icons/pen.png'),
  library: require('../../assets/icons/library.png'),
  documents: require('../../assets/icons/documents.png'),
  reading: require('../../assets/icons/reading.png'),
  favorites: require('../../assets/icons/favorites.png'),
  later: require('../../assets/icons/later.png'),
  finished: require('../../assets/icons/finished.png'),
  shelves: require('../../assets/icons/shelves.png'),
  create: require('../../assets/icons/create.png'),
  statistics: require('../../assets/icons/statistics.png'),
  settings: require('../../assets/icons/settings.png'),
  menu: require('../../assets/icons/menu.png'),
  search: require('../../assets/icons/search.png'),
  sort: require('../../assets/icons/sort.png'),
  back: require('../../assets/icons/back.png'),
  more: require('../../assets/icons/more.png'),
  close: require('../../assets/icons/close.png'),
  decrease: require('../../assets/icons/decrease.png'),
  check: require('../../assets/icons/check.png'),
  info: require('../../assets/icons/info.png'),
};

export type IconName = keyof typeof artwork;

type Props = {
  name: IconName;
  theme: Theme;
  size?: number;
  inverted?: boolean;
};

export function AppIcon({ name, theme, size = 24, inverted = false }: Props) {
  return (
    <Image
      accessible={false}
      importantForAccessibility="no"
      pointerEvents="none"
      source={artwork[name]}
      fadeDuration={0}
      resizeMode="contain"
      style={{
        width: size,
        height: size,
        tintColor: inverted ? theme.background : theme.accent,
      }}
    />
  );
}
