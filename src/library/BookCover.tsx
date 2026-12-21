import { Image, StyleSheet, Text, View } from 'react-native';
import type { CatalogBook } from '../documents/NativeBookCatalog';
import type { Theme } from '../theme/themes';
import type { Book } from './sampleLibrary';

type BookCoverProps = {
  book: Book | CatalogBook;
  theme: Theme;
};

export function BookCover({ book, theme }: BookCoverProps) {
  return (
    <View style={styles.frame}>
      {'cover' in book || book.coverUri ? (
        <Image
          source={'cover' in book ? book.cover : { uri: book.coverUri }}
          style={styles.image}
          resizeMode="contain"
          accessible={false}
        />
      ) : (
        <View
          style={[
            styles.fallback,
            { backgroundColor: theme.surface, borderColor: theme.accent },
          ]}
        >
          <Text numberOfLines={3} style={[styles.title, { color: theme.text }]}>
            {book.title}
          </Text>
          <Text style={[styles.format, { color: theme.accent }]}>
            {book.format}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    width: '100%',
    aspectRatio: 2 / 3,
    borderRadius: 6,
    overflow: 'hidden',
  },
  image: { width: '100%', height: '100%' },
  fallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 6,
    gap: 6,
    borderRadius: 6,
    borderWidth: StyleSheet.hairlineWidth,
  },
  title: { fontSize: 12, textAlign: 'center' },
  format: { fontSize: 11, fontWeight: 'bold' },
});
