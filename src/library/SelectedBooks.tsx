import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { CatalogBook } from '../documents/NativeBookCatalog';
import type { Theme } from '../theme/themes';

type Props = {
  books: CatalogBook[];
  columns: number;
  theme: Theme;
  onRemove: (book: CatalogBook) => void;
  removing?: boolean;
};

export function SelectedBooks({
  books,
  columns,
  theme,
  onRemove,
  removing,
}: Props) {
  const gap = 4;
  const width = (100 - (columns - 1) * gap) / columns;
  return (
    <View style={[styles.grid, { columnGap: `${gap}%` }]}>
      {books.map(book => (
        <View
          key={book.id}
          style={[
            styles.cover,
            { backgroundColor: theme.surface, width: `${width}%` },
          ]}
        >
          <Text style={[styles.format, { color: theme.accent }]}>
            {book.format}
          </Text>
          <Text style={[styles.title, { color: theme.text }]} numberOfLines={5}>
            {book.title}
          </Text>
          {!book.available && (
            <Text style={{ color: theme.text }}>Access unavailable</Text>
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Remove ${book.title} from Library`}
            accessibilityHint="Keeps the file in All Documents and on your device"
            disabled={removing}
            onPress={() => onRemove(book)}
            style={({ pressed }) => [
              styles.remove,
              (pressed || removing) && styles.dimmed,
            ]}
          >
            <Text style={[styles.label, { color: theme.accent }]}>
              Remove from Library
            </Text>
          </Pressable>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 20, marginTop: 24 },
  cover: { minHeight: 210, padding: 16, gap: 18, borderRadius: 12 },
  format: { fontSize: 13, fontWeight: 'bold', letterSpacing: 1 },
  title: { fontSize: 18, fontWeight: '600' },
  remove: { marginTop: 'auto', minHeight: 48, justifyContent: 'center' },
  label: { fontWeight: '600', fontSize: 14 },
  dimmed: { opacity: 0.6 },
});
