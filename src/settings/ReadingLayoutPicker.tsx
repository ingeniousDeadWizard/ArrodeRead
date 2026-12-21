import { StyleSheet, Text, View } from 'react-native';
import { AppIcon } from '../components/AppIcon';
import { QuickPress } from '../components/QuickPress';
import type { CatalogBook } from '../documents/NativeBookCatalog';
import { ReadingCards } from '../library/ContinueReading';
import { sampleRecentBooks } from '../library/sampleLibrary';
import type { Theme } from '../theme/themes';
import type { ReadingLayout } from './preferences';

type Props = {
  theme: Theme;
  layout: ReadingLayout;
  onSelect: (layout: ReadingLayout) => void;
  disabled?: boolean;
  tour?: { books: CatalogBook[]; open: (book: CatalogBook) => void };
};

export function ReadingLayoutPicker({
  theme,
  layout,
  onSelect,
  disabled = false,
  tour,
}: Props) {
  const description =
    layout === 'focus'
      ? 'Show your last book with its title, author and progress.'
      : 'Show up to three recent covers with progress for each book.';
  return (
    <View style={styles.section}>
      <View style={styles.heading}>
        <AppIcon name="reading" theme={theme} size={20} />
        <Text
          accessibilityRole="header"
          style={[styles.title, { color: theme.text }]}
        >
          Continue Reading
        </Text>
      </View>
      <View
        style={styles.choices}
        accessibilityRole="radiogroup"
        accessibilityLabel="Continue Reading"
      >
        {(['focus', 'recent'] as const).map(option => {
          const selected = layout === option;
          const label = option === 'focus' ? 'One book' : 'Three books';
          return (
            <QuickPress
              key={option}
              accessibilityRole="radio"
              accessibilityLabel={label}
              accessibilityState={{ checked: selected, disabled }}
              disabled={disabled}
              onPress={() => onSelect(option)}
              style={[
                styles.choice,
                { backgroundColor: selected ? theme.accent : theme.surface },
              ]}
            >
              <Text
                style={[
                  styles.label,
                  { color: selected ? theme.background : theme.text },
                ]}
              >
                {label}
              </Text>
            </QuickPress>
          );
        })}
      </View>
      <View
        testID="reading-layout-preview"
        style={styles.preview}
        importantForAccessibility={tour ? 'auto' : 'no-hide-descendants'}
        accessibilityElementsHidden={!tour}
      >
        {tour ? (
          <ReadingCards
            theme={theme}
            layout={layout}
            books={tour.books}
            onSelect={tour.open}
          />
        ) : (
          <ReadingCards
            theme={theme}
            layout={layout}
            books={sampleRecentBooks}
          />
        )}
      </View>
      <Text
        accessibilityLiveRegion="polite"
        style={[styles.description, { color: theme.text }]}
      >
        {description}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    width: '100%',
    maxWidth: 304,
    alignSelf: 'center',
    alignItems: 'center',
    gap: 10,
  },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontSize: 17, fontWeight: '600', flexShrink: 1 },
  choices: { flexDirection: 'row', width: '100%', gap: 8 },
  choice: {
    flex: 1,
    justifyContent: 'center',
    minHeight: 48,
    borderRadius: 12,
    padding: 8,
  },
  label: { textAlign: 'center', fontSize: 15, fontWeight: '600' },
  // Reserve room for the taller row so the controls below stay put.
  preview: { width: '100%', minHeight: 166, justifyContent: 'center' },
  description: {
    fontSize: 15,
    lineHeight: 21,
    minHeight: 42,
    textAlign: 'center',
    opacity: 0.8,
  },
});
