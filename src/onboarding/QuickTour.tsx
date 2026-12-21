import { useState } from 'react';
import { Image, Modal, StyleSheet, Text, View } from 'react-native';
import { ActionButton } from '../components/ActionButton';
import { AppIcon } from '../components/AppIcon';
import { QuickPress } from '../components/QuickPress';
import { Screen } from '../components/Screen';
import { DocumentRow } from '../documents/DocumentRow';
import type { CatalogBook } from '../documents/NativeBookCatalog';
import { BookCover } from '../library/BookCover';
import { sampleRecentBooks, sampleShelves } from '../library/sampleLibrary';
import type { ReadingStyle } from '../reader/preferences';
import type { ReadingLayout } from '../settings/preferences';
import { ReadingLayoutPicker } from '../settings/ReadingLayoutPicker';
import type { Theme } from '../theme/themes';
import { Entrance } from './Entrance';
import { TourLibrary, type TourBook } from './TourLibrary';
import { TourReader } from './TourReader';

type Props = {
  theme: Theme;
  reading?: ReadingStyle;
};

export function QuickTourButton({
  theme,
  reading,
  disabled,
}: Props & { disabled: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <QuickPress
        accessibilityRole="button"
        accessibilityLabel="Quick tour"
        accessibilityHint="Practice with sample books without changing your library"
        disabled={disabled}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [
          styles.button,
          reading && styles.preview,
          (pressed || disabled) && styles.dim,
        ]}
      >
        {reading && (
          <View
            style={styles.shelf}
            importantForAccessibility="no-hide-descendants"
          >
            {sampleRecentBooks.map((book, i) => (
              <View
                key={book.id}
                style={[styles.cover, i === 1 && styles.middle]}
              >
                <BookCover book={book} theme={theme} />
              </View>
            ))}
            <View style={[styles.board, { backgroundColor: theme.surface }]} />
          </View>
        )}
        <View style={styles.link}>
          <AppIcon name="reading" size={20} theme={theme} />
          <Text style={[styles.linkText, { color: theme.accent }]}>
            Quick tour
          </Text>
        </View>
        {reading && (
          <Text style={[styles.caption, { color: theme.text }]}>
            Try the grid, reader tools and Continue Reading layouts with sample
            books.
          </Text>
        )}
      </QuickPress>
      {open && (
        <QuickTour
          theme={theme}
          reading={reading}
          close={() => setOpen(false)}
        />
      )}
    </>
  );
}

// Only this mounted tour owns these rows. No device URIs or catalog writes.
function sampleDocuments(): TourBook[] {
  const books = sampleShelves.flatMap(shelf => shelf.books);
  const documents = new Set(sampleRecentBooks.map(book => book.id));
  return [
    ...sampleRecentBooks,
    ...books.filter(book => !documents.has(book.id)),
  ].map(book => ({
    id: book.id,
    title: book.title,
    author: book.author,
    uri: 'sample://' + book.id,
    coverUri: Image.resolveAssetSource(book.cover)?.uri,
    format: 'EPUB',
    available: true,
    inLibrary: !documents.has(book.id),
    progress: book.progress / 100,
  }));
}

const steps = ['discover', 'organize', 'read', 'resume'] as const;
type Step = (typeof steps)[number];
const titles = {
  discover: 'All Documents',
  organize: 'Your Library',
  read: 'Try the reader',
  resume: 'Pick up where you left off',
};

function QuickTour({ theme, reading, close }: Props & { close: () => void }) {
  const [step, setStep] = useState<Step>('discover');
  const [books, setBooks] = useState(sampleDocuments);
  const [recent, setRecent] = useState(() => books.slice(0, 3));
  const [current] = recent;
  const [layout, setLayout] = useState<ReadingLayout>('focus');
  const [origin, setOrigin] = useState<'discover' | 'organize'>('organize');
  const [bookmarks, setBookmarks] = useState<string[]>([]);
  const documents = books.slice(0, sampleRecentBooks.length);
  const added = documents.some(book => book.inLibrary);
  const index = steps.indexOf(step);
  const marked = bookmarks.includes(current.id);
  const text = { color: theme.text };

  function back() {
    if (step === 'discover') close();
    else if (step === 'read') setStep(origin);
    else setStep(steps[index - 1]);
  }

  function openBook(book: CatalogBook) {
    setRecent(list => [
      { ...book, progress: book.progress || 0.01 },
      ...list.filter(item => item.id !== book.id).slice(0, 2),
    ]);
    if (step === 'discover' || step === 'organize') setOrigin(step);
    setStep('read');
  }

  function update(book: TourBook) {
    setBooks(list => list.map(item => (item.id === book.id ? book : item)));
  }

  return (
    <Modal visible onRequestClose={back}>
      <Screen key={step} theme={theme}>
        <View style={styles.nav}>
          <QuickPress
            accessibilityRole="button"
            accessibilityLabel="Back"
            style={styles.back}
            onPress={back}
          >
            <AppIcon name="back" theme={theme} />
          </QuickPress>
          <Text style={[styles.counter, text]}>
            Quick tour · {index + 1} of {steps.length}
          </Text>
          <QuickPress
            accessibilityRole="button"
            accessibilityLabel={step === 'resume' ? 'Close tour' : 'Skip tour'}
            style={styles.skip}
            onPress={close}
          >
            <Text style={[styles.linkText, { color: theme.accent }]}>
              {step === 'resume' ? 'Close' : 'Skip'}
            </Text>
          </QuickPress>
        </View>
        <Entrance>
          <View style={styles.body}>
            <Text
              accessibilityRole="header"
              accessibilityLiveRegion="polite"
              style={[styles.title, text]}
            >
              {titles[step]}
            </Text>
            {step === 'discover' && (
              <>
                <Text
                  accessibilityLiveRegion="polite"
                  style={[styles.hint, text]}
                >
                  {added
                    ? 'Swipe left to remove a book from Library. The file stays on your device.'
                    : 'Find All Documents in the side menu. Swipe right on a sample book or tap Add to Library.'}
                </Text>
                {documents.map(book => (
                  <DocumentRow
                    key={book.id}
                    theme={theme}
                    book={book}
                    busy={false}
                    onMembershipChange={(item, inLibrary) =>
                      update({ ...item, inLibrary })
                    }
                    open={openBook}
                  />
                ))}
                <Text style={[styles.note, text]}>
                  These sample books stay in the tour.
                </Text>
              </>
            )}
            {step === 'organize' && (
              <TourLibrary
                books={books.filter(book => book.inLibrary)}
                theme={theme}
                openBook={openBook}
                update={update}
              />
            )}
            {step === 'read' && (
              <TourReader
                book={current}
                theme={theme}
                reading={reading}
                marked={marked}
                toggle={() =>
                  setBookmarks(ids =>
                    marked
                      ? ids.filter(id => id !== current.id)
                      : [...ids, current.id],
                  )
                }
                close={() =>
                  setStep(origin === 'discover' ? 'discover' : 'resume')
                }
              />
            )}
            {step === 'resume' && (
              <>
                <Text style={[styles.hint, text]}>
                  Try both layouts for the row above your grid. Choose your
                  favorite later in Settings.
                </Text>
                <ReadingLayoutPicker
                  theme={theme}
                  layout={layout}
                  onSelect={setLayout}
                  tour={{ books: recent, open: openBook }}
                />
                <Text style={[styles.note, text]}>
                  {marked
                    ? 'Tap the first cover to revisit your sample bookmark.'
                    : 'Tap a cover to pick up where you left off.'}
                </Text>
              </>
            )}
          </View>
          {step === 'discover' && (
            <ActionButton
              label="View Library"
              theme={theme}
              onPress={() => setStep('organize')}
            />
          )}
          {step === 'read' && origin === 'organize' && (
            <ActionButton
              label="Preview Continue Reading"
              theme={theme}
              onPress={() => setStep('resume')}
            />
          )}
          {step === 'resume' && (
            <ActionButton label="Finish tour" theme={theme} onPress={close} />
          )}
        </Entrance>
      </Screen>
    </Modal>
  );
}

const styles = StyleSheet.create({
  button: { alignItems: 'center', justifyContent: 'center', minHeight: 48 },
  preview: {
    width: '100%',
    maxWidth: 300,
    paddingVertical: 10,
    marginBottom: 18,
  },
  dim: { opacity: 0.6 },
  shelf: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: 8,
    width: '100%',
    paddingBottom: 7,
    marginBottom: 10,
  },
  cover: { width: '24%' },
  middle: { width: '28%' },
  board: {
    position: 'absolute',
    bottom: 0,
    height: 7,
    width: '100%',
    borderRadius: 4,
  },
  link: { flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 32 },
  linkText: { fontSize: 16, fontWeight: '600' },
  caption: { opacity: 0.75, textAlign: 'center', fontSize: 14 },
  nav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  back: { minWidth: 56, minHeight: 48, justifyContent: 'center' },
  skip: {
    minWidth: 56,
    minHeight: 48,
    justifyContent: 'center',
    alignItems: 'flex-end',
  },
  counter: {
    flexShrink: 1,
    fontSize: 15,
    fontWeight: '600',
    textAlign: 'center',
  },
  body: { flexGrow: 1, justifyContent: 'center', paddingVertical: 20 },
  title: {
    fontSize: 26,
    fontWeight: 'bold',
    letterSpacing: -0.6,
    textAlign: 'center',
    marginBottom: 12,
  },
  hint: { fontSize: 17, lineHeight: 25, textAlign: 'center', marginBottom: 16 },
  note: {
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
    opacity: 0.75,
    marginTop: 22,
  },
});
