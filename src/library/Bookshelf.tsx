import { QuickPress } from '../components/QuickPress';
import { StyleSheet, Text, View } from 'react-native';
import type { Theme } from '../theme/themes';
import { BookCover } from './BookCover';
import type { Book, Shelf } from './sampleLibrary';

type BookshelfProps = {
  shelf: Shelf;
  theme: Theme;
  columns: number;
  onSelect: (book: Book) => void;
};

export function shelfColumns(width: number, fontScale: number) {
  const spacePerBook = 160 * Math.max(1, fontScale);
  return Math.max(1, Math.min(5, Math.floor(width / spacePerBook)));
}

export function Bookshelf({ shelf, theme, columns, onSelect }: BookshelfProps) {
  const count = shelf.books.length;
  const gap = 4;
  const width = (100 - (columns - 1) * gap) / columns;

  return (
    <View style={styles.shelf}>
      <View style={styles.heading}>
        <Text
          accessibilityRole="header"
          style={[styles.name, { color: theme.text }]}
        >
          {shelf.name}
        </Text>
        <Text style={[styles.count, { color: theme.text }]}>
          {count} {count === 1 ? 'book' : 'books'}
        </Text>
      </View>
      <View style={[styles.grid, { columnGap: `${gap}%` }]}>
        {shelf.books.map(book => (
          <QuickPress
            key={book.id}
            accessibilityRole="button"
            accessibilityLabel={`${book.title} by ${book.author}`}
            accessibilityHint="Move this sample book to Continue Reading"
            onPress={() => onSelect(book)}
            style={({ pressed }) => [
              { width: `${width}%` },
              pressed && styles.pressed,
            ]}
          >
            <BookCover book={book} theme={theme} />
            <Text
              numberOfLines={2}
              style={[styles.title, { color: theme.text }]}
            >
              {book.title}
            </Text>
            <Text
              numberOfLines={2}
              style={[styles.author, { color: theme.text }]}
            >
              {book.author}
            </Text>
          </QuickPress>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  shelf: { marginTop: 26 },
  heading: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  name: { fontSize: 20, fontWeight: 'bold' },
  count: { fontSize: 14, opacity: 0.68 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 22 },
  title: { marginTop: 10, fontSize: 16, fontWeight: 'bold' },
  author: { marginTop: 4, opacity: 0.72, fontSize: 14 },
  pressed: { opacity: 0.7 },
});
