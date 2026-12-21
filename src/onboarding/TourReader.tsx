import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { QuickPress } from '../components/QuickPress';
import { AppIcon } from '../components/AppIcon';
import type { CatalogBook } from '../documents/NativeBookCatalog';
import { readerStorage } from '../reader/marks';
import device from '../reader/NativeReaderDevice';
import {
  defaults,
  parseReaderSettings,
  readingColors,
  type ReadingStyle,
} from '../reader/preferences';
import type { Theme } from '../theme/themes';

// Short practice passages, independent of the reader's files and saved marks.
const samples: Record<string, string> = {
  'time-machine':
    'The clock struck twelve twice. Between the two chimes, a forest grew where the station had been.',
  'secret-garden':
    'A robin landed on the wall. Behind a curtain of ivy, a small brass handle caught the morning light.',
  'moby-dick':
    'By dawn the last lighthouse had slipped below the horizon. The sea was the color of an old silver coin.',
  moonstone:
    'The case was empty. A single grain of yellow sand lay in the fold of the velvet.',
  'jane-eyre':
    'The letter was still in my coat pocket when I reached the gates. I had made up my mind.',
  odyssey:
    'The wind fell still. Across the water, a thin ribbon of smoke rose from the island he remembered.',
};

const tips = [
  [
    'quotes',
    'Hold a word and pick a color to highlight it. Find highlights from Library books in the side menu under Quotes.',
  ],
  ['pen', 'Tap the page, then Draw to sketch. Tap Done to scroll again.'],
  [
    'bookmark',
    'Find bookmarks under Chapters or Pages. Tap a highlight to edit its note or color.',
  ],
] as const;

type Props = {
  book: CatalogBook;
  theme: Theme;
  reading?: ReadingStyle;
  marked: boolean;
  toggle: () => void;
  close: () => void;
};

export function TourReader({
  book,
  theme,
  reading,
  marked,
  toggle,
  close,
}: Props) {
  const [controls, setControls] = useState(false);
  const [settings, setSettings] = useState({ ...defaults, ...reading });
  const [customFont, setCustomFont] = useState<string>();

  useEffect(() => {
    if (reading) return;
    // Replaying from Settings reads only the global style. Never start a
    // reading session, change the display or load a real book's annotations.
    let active = true;
    async function load() {
      try {
        const saved = await readerStorage.getMany(['preferences']);
        const style = parseReaderSettings(saved.preferences);
        if (!active) return;
        setSettings(style);
        if (style.font === 'custom' && device) {
          const font = await device.font('');
          if (active) setCustomFont(font);
        }
      } catch {
        // The sample remains usable with the built-in defaults.
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [reading]);

  const page = readingColors(theme, settings);
  const hint = !controls
    ? 'Tap the sample page to show the reading controls.'
    : marked
    ? 'Bookmark saved. Tap the close icon at the top left to leave the book.'
    : 'Tap the bookmark in the top right to save this spot.';
  return (
    <>
      <Text
        accessibilityLiveRegion="polite"
        style={[styles.hint, { color: theme.text }]}
      >
        {hint}
      </Text>
      <View
        style={[
          styles.page,
          { backgroundColor: page.background, borderColor: theme.surface },
        ]}
      >
        <QuickPress
          accessibilityRole="button"
          accessibilityLabel={
            controls ? 'Hide reading controls' : 'Show reading controls'
          }
          accessibilityHint={samples[book.id]}
          onPress={() => setControls(value => !value)}
          style={styles.paper}
        >
          <Text style={[styles.chapter, { color: page.accent }]}>
            Sample page
          </Text>
          <Text
            style={{
              color: page.text,
              fontSize: settings.size,
              lineHeight: settings.size * settings.spacing,
              fontFamily:
                settings.font === 'custom' ? customFont : settings.font,
            }}
          >
            {samples[book.id]}
          </Text>
        </QuickPress>
        {controls && (
          <View style={[styles.toolbar, { backgroundColor: theme.surface }]}>
            <QuickPress
              accessibilityRole="button"
              accessibilityLabel="Close sample book"
              onPress={close}
              style={styles.icon}
            >
              <AppIcon name="close" theme={theme} />
            </QuickPress>
            <Text
              numberOfLines={1}
              style={[styles.name, { color: theme.text }]}
            >
              {book.title}
            </Text>
          </View>
        )}
        {(controls || marked) && (
          <QuickPress
            accessibilityRole="button"
            accessibilityLabel={marked ? 'Remove bookmark' : 'Add bookmark'}
            accessibilityState={{ selected: marked }}
            style={styles.bookmark}
            onPress={toggle}
          >
            <AppIcon
              name={marked ? 'marked' : 'bookmark'}
              theme={controls ? theme : page}
            />
          </QuickPress>
        )}
      </View>
      <View style={styles.tips}>
        <Text
          accessibilityRole="header"
          style={[styles.tipsTitle, { color: theme.text }]}
        >
          In your own books
        </Text>
        {tips.map(([icon, tip]) => (
          <View key={icon} style={styles.tip}>
            <AppIcon name={icon} theme={theme} size={20} />
            <Text style={[styles.tipText, { color: theme.text }]}>{tip}</Text>
          </View>
        ))}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  hint: { fontSize: 17, lineHeight: 25, textAlign: 'center', marginBottom: 20 },
  tips: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: 400,
    marginTop: 20,
    gap: 12,
  },
  tipsTitle: { fontWeight: '600', fontSize: 17 },
  tip: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  tipText: { flex: 1, fontSize: 15, lineHeight: 21 },
  page: {
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
    width: '100%',
    maxWidth: 400,
    alignSelf: 'center',
  },
  paper: {
    minHeight: 320,
    paddingHorizontal: 22,
    paddingTop: 70,
    paddingBottom: 38,
    justifyContent: 'center',
  },
  chapter: {
    fontSize: 17,
    fontStyle: 'italic',
    fontFamily: 'serif',
    marginBottom: 14,
  },
  toolbar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: 52,
  },
  name: { fontSize: 16, fontWeight: 'bold', flex: 1 },
  icon: {
    width: 52,
    height: 52,
    justifyContent: 'center',
    alignItems: 'center',
  },
  bookmark: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: 52,
    height: 52,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
