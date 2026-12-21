import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { ReadingLayout } from '../settings/preferences';
import type { Theme } from '../theme/themes';
import { BookCover } from './BookCover';
import type { Book } from './sampleLibrary';

type ContinueReadingProps = {
  theme: Theme;
  books: Book[];
  layout: ReadingLayout;
  onSelect: (book: Book) => void;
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

export function ContinueReading({
  theme,
  books,
  layout,
  onSelect,
}: ContinueReadingProps) {
  const [first] = books;
  if (!first) {
    return null;
  }

  return (
    <View style={styles.section}>
      <Text
        accessibilityRole="header"
        style={[styles.heading, { color: theme.text }]}
      >
        Continue Reading
      </Text>
      {layout === 'focus' ? (
        <View style={[styles.focus, { backgroundColor: theme.surface }]}>
          <View style={styles.thumbnail}>
            <BookCover book={first} />
          </View>
          <View style={styles.details}>
            <Text style={[styles.title, { color: theme.text }]}>
              {first.title}
            </Text>
            <Text style={[styles.author, { color: theme.text }]}>
              {first.author}
            </Text>
            <Progress theme={theme} value={first.progress} />
          </View>
        </View>
      ) : (
        <View style={styles.row}>
          {books.slice(0, 3).map(book => (
            <Pressable
              key={book.id}
              accessibilityRole="button"
              accessibilityLabel={`${book.title}, ${book.progress}% read`}
              onPress={() => onSelect(book)}
              style={({ pressed }) => [
                styles.recent,
                pressed && styles.pressed,
              ]}
            >
              <BookCover book={book} />
              <Progress theme={theme} value={book.progress} />
            </Pressable>
          ))}
        </View>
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
