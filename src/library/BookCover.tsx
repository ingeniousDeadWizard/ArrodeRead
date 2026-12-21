import { Image, StyleSheet, View } from 'react-native';
import type { Book } from './sampleLibrary';

export function BookCover({ book }: { book: Book }) {
  return (
    <View style={styles.frame}>
      <Image
        source={book.cover}
        style={styles.image}
        resizeMode="contain"
        accessible={false}
      />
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
});
