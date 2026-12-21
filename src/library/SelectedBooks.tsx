import { displayPercent } from '../reader/location';
import { QuickPress } from '../components/QuickPress';
import { AppIcon } from '../components/AppIcon';
import { Image, StyleSheet, Text, View } from 'react-native';
import type { CatalogBook } from '../documents/NativeBookCatalog';
import type { Theme } from '../theme/themes';

type Props = {
  books: CatalogBook[];
  columns: number;
  theme: Theme;
  busy: boolean;
  selected: Set<string>;
  onOpen: (book: CatalogBook) => void;
  onSelect?: (id: string) => void;
  onOptions: (book: CatalogBook) => void;
};

export function SelectedBooks({
  books,
  columns,
  theme,
  busy,
  selected,
  onOpen,
  onSelect,
  onOptions,
}: Props) {
  const width = 100 / columns;
  return (
    <View style={styles.grid}>
      {books.map(book => {
        const checked = selected.has(book.id);
        const selecting = !!onSelect && selected.size > 0;
        const progress =
          book.readingStatus === 'finished' ? 1 : book.progress ?? 0;
        return (
          <View key={book.id} style={[styles.column, { width: `${width}%` }]}>
            <View style={[styles.artwork, { backgroundColor: theme.surface }]}>
              <QuickPress
                accessibilityRole="button"
                accessibilityLabel={`${selecting ? 'Select' : 'Open'} ${
                  book.title
                }`}
                accessibilityHint={
                  onSelect ? 'Hold to select multiple books' : undefined
                }
                accessibilityState={{ selected: checked }}
                disabled={busy}
                onLongPress={onSelect ? () => onSelect(book.id) : undefined}
                onPress={() => (selecting ? onSelect(book.id) : onOpen(book))}
                style={({ pressed }) => [
                  StyleSheet.absoluteFill,
                  styles.center,
                  pressed && styles.pressed,
                ]}
              >
                {book.coverUri ? (
                  <Image
                    source={{ uri: book.coverUri }}
                    style={StyleSheet.absoluteFill}
                    resizeMode="cover"
                    accessible={false}
                  />
                ) : (
                  <Text style={[styles.format, { color: theme.accent }]}>
                    {book.format}
                  </Text>
                )}
                {selecting && (
                  <View
                    style={[
                      styles.check,
                      {
                        backgroundColor: checked ? theme.accent : theme.surface,
                      },
                    ]}
                  >
                    {checked && (
                      <AppIcon name="check" theme={theme} size={18} inverted />
                    )}
                  </View>
                )}
              </QuickPress>
              {!selecting && (
                <QuickPress
                  accessibilityRole="button"
                  accessibilityLabel={`Options for ${book.title}`}
                  accessibilityHint="View book details and actions"
                  disabled={busy}
                  onPress={() => onOptions(book)}
                  style={styles.options}
                >
                  {({ pressed }) => (
                    <View style={[styles.dots, pressed && styles.pressed]}>
                      <View style={styles.dot} />
                      <View style={styles.dot} />
                      <View style={styles.dot} />
                    </View>
                  )}
                </QuickPress>
              )}
            </View>
            {progress > 0 && (
              <View
                style={styles.track}
                accessible
                accessibilityRole="progressbar"
                accessibilityLabel={`Progress for ${book.title}`}
                accessibilityValue={{
                  min: 0,
                  max: 100,
                  now: displayPercent(progress),
                }}
              >
                <View
                  style={[
                    styles.fill,
                    {
                      width: `${progress * 100}%`,
                      backgroundColor: theme.accent,
                    },
                  ]}
                />
              </View>
            )}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    marginTop: 8,
  },
  column: { paddingHorizontal: 4 },
  artwork: {
    width: '100%',
    aspectRatio: 7 / 10,
    borderRadius: 4,
    overflow: 'hidden',
  },
  center: { justifyContent: 'center', alignItems: 'center' },
  format: { fontSize: 13, fontWeight: 'bold', letterSpacing: 1 },
  options: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 48,
    height: 48,
    alignItems: 'flex-end',
    justifyContent: 'flex-end',
    paddingRight: 12,
    paddingBottom: 10,
  },
  dots: { gap: 2 },
  dot: { width: 4, height: 4, borderRadius: 2, backgroundColor: '#aaa' },
  pressed: { opacity: 0.65 },
  check: {
    position: 'absolute',
    right: 8,
    top: 8,
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderColor: '#888',
    borderWidth: 1,
  },
  fill: { height: 3 },
  track: {
    position: 'absolute',
    bottom: -4,
    left: 4,
    right: 4,
    height: 3,
    borderRadius: 2,
    overflow: 'hidden',
  },
});
