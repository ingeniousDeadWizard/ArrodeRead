import { displayPercent } from '../reader/location';
import { QuickPress } from '../components/QuickPress';
import type { ReactNode } from 'react';
import {
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import type { CatalogBook } from '../documents/NativeBookCatalog';
import type { ReadingLayout } from '../settings/preferences';
import type { Theme } from '../theme/themes';
import { BookCover } from './BookCover';
import type { Book } from './sampleLibrary';

type ReadingCardsProps<T> = {
  theme: Theme;
  books: T[];
  layout: ReadingLayout;
  onSelect?: (book: T) => void;
};

function Progress({ theme, value }: { theme: Theme; value: number }) {
  return (
    <View style={styles.progress}>
      <View style={styles.track}>
        <View style={[styles.rail, { backgroundColor: theme.text }]} />
        <View
          style={[
            styles.fill,
            { width: `${value}%`, backgroundColor: theme.accent },
          ]}
        />
      </View>
      <Text style={[styles.percent, { color: theme.text }]}>{value}%</Text>
    </View>
  );
}

// The catalog stores a fraction. Sample books already use whole percentages.
function percent(book: Book | CatalogBook) {
  return 'cover' in book ? book.progress : displayPercent(book.progress ?? 0);
}

export function ContinueReading<T extends Book | CatalogBook>(
  props: Required<ReadingCardsProps<T>>,
) {
  if (!props.books.length) return null;
  return (
    <View style={styles.section}>
      <Text
        accessibilityRole="header"
        style={[styles.heading, { color: props.theme.text }]}
      >
        Continue Reading
      </Text>
      <ReadingCards {...props} />
    </View>
  );
}

// Library and the layout picker render the same cards. A preview has no
// action, so its covers must not behave like buttons or open a real book.
export function ReadingCards<T extends Book | CatalogBook>({
  theme,
  books,
  layout,
  onSelect,
}: ReadingCardsProps<T>) {
  const [first] = books;
  if (!first) return null;
  function card(book: T, style: StyleProp<ViewStyle>, children: ReactNode) {
    if (!onSelect)
      return (
        <View key={book.id} style={style}>
          {children}
        </View>
      );
    return (
      <QuickPress
        key={book.id}
        accessibilityRole="button"
        accessibilityLabel={
          layout === 'recent' && 'cover' in book
            ? `${book.title}, ${percent(book)}% read`
            : `Resume ${book.title}`
        }
        accessibilityValue={{ text: `${percent(book)}% read` }}
        onPress={() => onSelect(book)}
        style={({ pressed }) => [style, pressed && styles.pressed]}
      >
        {children}
      </QuickPress>
    );
  }

  if (layout === 'focus') {
    return card(
      first,
      [styles.focus, { backgroundColor: theme.surface }],
      <>
        <View style={styles.thumbnail}>
          <BookCover book={first} theme={theme} />
        </View>
        <View style={styles.details}>
          <Text numberOfLines={2} style={[styles.title, { color: theme.text }]}>
            {first.title}
          </Text>
          {!!first.author && (
            <Text
              numberOfLines={1}
              style={[styles.author, { color: theme.text }]}
            >
              {first.author}
            </Text>
          )}
          <Progress theme={theme} value={percent(first)} />
        </View>
      </>,
    );
  }
  return (
    <View style={styles.row}>
      {books.slice(0, 3).map(book =>
        card(
          book,
          styles.recent,
          <>
            <BookCover book={book} theme={theme} />
            <Progress theme={theme} value={percent(book)} />
          </>,
        ),
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: 24, gap: 14 },
  heading: { fontWeight: 'bold', fontSize: 20 },
  focus: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 16,
    gap: 16,
    maxWidth: 500,
  },
  thumbnail: { width: 76 },
  details: { flex: 1 },
  title: { fontSize: 18, fontWeight: 'bold' },
  author: { fontSize: 14, marginTop: 4, marginBottom: 8, opacity: 0.72 },
  progress: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
  },
  track: { flex: 1, height: 4, borderRadius: 2, overflow: 'hidden' },
  rail: { ...StyleSheet.absoluteFill, opacity: 0.22 },
  fill: { height: '100%' },
  percent: { fontSize: 13, fontVariant: ['tabular-nums'] },
  row: { flexDirection: 'row', gap: 14, maxWidth: 400 },
  recent: { flex: 1, maxWidth: '31%', flexBasis: 0 },
  pressed: { opacity: 0.7 },
});
