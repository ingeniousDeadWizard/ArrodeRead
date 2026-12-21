import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  AppState,
  BackHandler,
  Platform,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppIcon, type IconName } from '../components/AppIcon';
import catalog, {
  type BookSection,
  type CatalogBook,
} from '../documents/NativeBookCatalog';
import type { Theme } from '../theme/themes';
import { location } from './location';
import type { Bookmark } from './flow';
import { ReadingFlow } from './ReadingFlow';
import { readingColors, useReaderPreferences, type Mark } from './preferences';
import { ReadingSettings } from './ReadingSettings';
import {
  Contents,
  BookSearch,
  MarkList,
  MarkEditor,
  passageNear,
} from './ReaderPanels';
import { ReaderStatus } from './ReaderStatus';
import { positionFor, type Passage } from './passages';
import { useReadingGestures } from './useReadingGestures';
import device from './NativeReaderDevice';

type Props = {
  book: CatalogBook;
  theme: Theme;
  close: () => void;
  onSaved: (
    id: string,
    position: string,
    progress: number,
    seconds: number,
    openedAt: number,
  ) => void;
};
type Panel = 'appearance' | 'contents' | 'marks' | 'edit' | 'search';

export function ReaderScreen({ book, theme, close, onSaved }: Props) {
  const { width } = useWindowDimensions();
  const pdf = book.format === 'PDF';
  const store = useReaderPreferences(book.id);
  const { settings, update, marks, ready, setWarning } = store;
  const pageTheme = useMemo(
    () => readingColors(theme, settings),
    [theme, settings],
  );
  const [panel, setPanel] = useState<Panel>();
  const [visible, setVisible] = useState(false);
  const [zoom, setZoom] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const [savedSeconds, setSavedSeconds] = useState(book.readSeconds ?? 0);
  const [error, setError] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [passage, setPassage] = useState<Passage>();
  const [editing, setEditing] = useState<Mark>();
  const [section, setSection] = useState<BookSection>();
  const [target, setTarget] = useState({
    position: book.position ?? '0:0.000000:flow',
    fragment: '',
  });
  const [returnTo, setReturnTo] = useState<string>();
  const bookmark = useRef({
    position: target.position,
    progress: book.progress ?? 0,
  });
  const [status, setStatus] = useState({
    index: location(target.position).index,
    percent: Math.round(bookmark.current.progress * 100),
  });
  const started = useRef<number | undefined>(undefined);
  const busy = useRef<Promise<boolean> | undefined>(undefined);
  const [screenReader, setScreenReader] = useState(false);
  useEffect(() => {
    let active = true;
    const change = (enabled: boolean) => {
      if (active) setScreenReader(enabled);
    };
    AccessibilityInfo.isScreenReaderEnabled()
      .then(change)
      .catch(() => {});
    const listener = AccessibilityInfo.addEventListener(
      'screenReaderChanged',
      change,
    );
    return () => {
      active = false;
      listener.remove();
    };
  }, []);
  const controls =
    screenReader || visible || error || saveError || !!store.warning;
  const gestures = useReadingGestures(pdf, zoom, setZoom, () =>
    setVisible(v => !v),
  );
  const count = section?.count ?? 0;
  const onPosition = useCallback((point: Bookmark) => {
    const index = location(point.position).index;
    const percent = Math.round(point.progress * 100);
    setStatus(prev =>
      prev.index === index && prev.percent === percent
        ? prev
        : { index, percent },
    );
  }, []);

  useEffect(() => {
    let active = true;
    const index = location(target.position).index;
    catalog!
      .readSection(book.id, index)
      .then(next => {
        if (!active) return;
        const anchor =
          target.fragment &&
          next.spans?.find(
            s => s.kind === 'anchor' && s.value === target.fragment,
          );
        const position = anchor
          ? positionFor(index, anchor.start)
          : target.position;
        bookmark.current = {
          position,
          progress:
            target.position === book.position
              ? book.progress ?? 0
              : index / next.count,
        };
        onPosition(bookmark.current);
        setSection(next);
        if (AppState.currentState !== 'background')
          started.current = Date.now();
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, [book.id, book.position, book.progress, target, onPosition]);

  useEffect(() => {
    if (!ready) return;
    device
      ?.display(
        true,
        !controls,
        settings.awake,
        settings.brightness,
        settings.orientation,
      )
      .catch(() => setWarning('Display controls are unavailable.'));
  }, [
    ready,
    controls,
    settings.awake,
    settings.brightness,
    settings.orientation,
    setWarning,
  ]);
  useEffect(
    () => () => {
      device?.display(false, false, false, -1, 'auto').catch(() => {});
    },
    [],
  );

  const save = useCallback(
    async (resume: boolean): Promise<boolean> => {
      if (busy.current) await busy.current;
      const start = started.current;
      if (start == null || !count || !catalog) return true;
      const now = Date.now();
      started.current = resume ? now : undefined;
      const seconds = Math.max(0, now - start) / 1000;
      const { position, progress } = bookmark.current;
      busy.current = catalog
        .saveReading(book.id, position, progress, seconds)
        .then(() => {
          onSaved(book.id, position, progress, seconds, now);
          setSavedSeconds(prev => prev + seconds);
          setSaveError(false);
          return true;
        })
        .catch(() => {
          started.current = start;
          setSaveError(true);
          return false;
        });
      const success = await busy.current;
      busy.current = undefined;
      return success;
    },
    [book.id, count, onSaved],
  );

  useEffect(() => {
    if (!count) return;
    const timer = setInterval(() => save(true), 20000);
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') started.current ??= Date.now();
      else save(false);
    });
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, [count, save]);

  const finish = useCallback(async () => {
    if (leaving) return;
    setLeaving(true);
    if (await save(false)) close();
    else setLeaving(false);
  }, [leaving, save, close]);
  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      finish();
      return true;
    });
    return () => back.remove();
  }, [finish]);

  const go = useCallback(
    async (position: string, fragment = '') => {
      if (leaving) return;
      setPanel(undefined);
      setLeaving(true);
      if (await save(false)) {
        setSection(undefined);
        setError(false);
        setTarget({ position, fragment });
        setVisible(false);
      }
      setLeaving(false);
    },
    [leaving, save],
  );

  const link = useCallback(
    (href: string) => {
      const [index, fragment] = href.split('#');
      setReturnTo(bookmark.current.position);
      go(positionFor(Number(index)), fragment);
    },
    [go],
  );

  const edit = useCallback((mark?: Mark, selection?: Passage) => {
    setPassage(selection);
    setEditing(mark);
    setPanel('edit');
  }, []);
  const annotate = useCallback((p: Passage) => edit(undefined, p), [edit]);

  async function selectText() {
    const position = bookmark.current.position;
    const { index } = location(position);
    try {
      const text = catalog?.readText
        ? await catalog.readText(book.id, index)
        : (await catalog!.readSection(book.id, index)).text;
      const nearby = passageNear({ count, text }, position);
      if (nearby) edit(undefined, nearby);
      else
        setWarning(
          'No selectable text here. You can still bookmark this spot.',
        );
    } catch {
      setWarning('Couldn’t load text for this page.');
    }
  }

  function control(
    label: string,
    icon: IconName | undefined,
    action: () => void,
    disabled = false,
  ) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        disabled={disabled || leaving}
        onPress={action}
        style={({ pressed }) => [
          styles.control,
          (pressed || disabled || leaving) && styles.dim,
        ]}
      >
        {icon ? (
          <AppIcon name={icon} theme={theme} size={26} />
        ) : (
          <Text style={{ color: theme.accent }}>{label}</Text>
        )}
      </Pressable>
    );
  }
  const common = { theme, go, close: () => setPanel(undefined) };
  const size = pdf ? zoom : settings.size;
  function resize(delta: number) {
    if (pdf) setZoom(Math.min(4, Math.max(0, zoom + delta)));
    else
      update({
        ...settings,
        size: Math.min(40, Math.max(12, size + 2 * delta)),
      });
  }
  return (
    <SafeAreaView
      style={[styles.screen, { backgroundColor: pageTheme.background }]}
      edges={['left', 'right']}
    >
      <StatusBar
        hidden={!controls}
        barStyle={theme.dark ? 'light-content' : 'dark-content'}
      />
      <View style={styles.screen} testID="reader-surface" {...gestures}>
        {error ? (
          <View style={styles.center}>
            <Text accessibilityRole="alert" style={{ color: pageTheme.text }}>
              Couldn’t open this book. Check the file and its permissions.
            </Text>
            {location(target.position).index > 0 &&
              control('Start from beginning', undefined, () =>
                go(positionFor(0)),
              )}
          </View>
        ) : !section || !ready ? (
          <ActivityIndicator
            style={styles.screen}
            color={pageTheme.accent}
            accessibilityLabel="Opening book"
          />
        ) : (
          <ReadingFlow
            book={book}
            theme={pageTheme}
            zoom={zoom}
            width={width}
            initial={section}
            bookmark={bookmark}
            settings={settings}
            font={store.font}
            marks={marks}
            onPosition={onPosition}
            link={link}
            annotate={annotate}
          />
        )}
      </View>
      <ReaderStatus
        theme={pageTheme}
        settings={settings}
        progress={status.percent / 100}
        pdf={pdf}
        left={Math.max(0, count - status.index - 1)}
        seconds={savedSeconds}
      />
      {controls && (
        <>
          <SafeAreaView
            edges={['top']}
            style={[styles.top, { backgroundColor: theme.surface }]}
          >
            <View style={styles.toolbar}>
              {control('Close reader', 'close', finish)}
              <Text
                numberOfLines={1}
                style={[styles.title, { color: theme.text }]}
              >
                {book.title}
              </Text>
              {control(
                'Decrease size',
                'decrease',
                () => resize(-1),
                size <= (pdf ? 0 : 12),
              )}
              {control(
                'Increase size',
                'create',
                () => resize(1),
                size >= (pdf ? 4 : 40),
              )}
              {control('Reading settings', 'settings', () =>
                setPanel('appearance'),
              )}
            </View>
            {saveError && (
              <View style={styles.message}>
                <Text accessibilityRole="alert" style={{ color: theme.text }}>
                  Couldn’t save your position. Try closing again.
                </Text>
                {control('Close without saving', undefined, close)}
              </View>
            )}
            {!!store.warning && (
              <View style={styles.message}>
                <Text accessibilityRole="alert" style={{ color: theme.text }}>
                  {store.warning}
                </Text>
                {control('Dismiss', undefined, () => setWarning(''))}
              </View>
            )}
          </SafeAreaView>
          {section && (
            <SafeAreaView
              edges={['bottom']}
              style={[styles.bottom, { backgroundColor: theme.surface }]}
            >
              <View style={styles.toolbar}>
                {returnTo &&
                  control('Back to passage', 'back', () => {
                    go(returnTo);
                    setReturnTo(undefined);
                  })}
                {control(pdf ? 'Go to page' : 'Contents', 'documents', () =>
                  setPanel('contents'),
                )}
                {control(
                  'Search in book',
                  'search',
                  () => setPanel('search'),
                  !catalog?.readText || (pdf && Number(Platform.Version) < 35),
                )}
                {control('Bookmarks and notes', 'later', () =>
                  setPanel('marks'),
                )}
                {control('Select text', undefined, selectText)}
                <Text style={{ color: theme.text }}>{status.percent}%</Text>
              </View>
            </SafeAreaView>
          )}
        </>
      )}
      {panel === 'appearance' && (
        <ReadingSettings
          theme={theme}
          pdf={pdf}
          settings={settings}
          apply={update}
          setFont={store.setFont}
          close={common.close}
        />
      )}
      {section && panel === 'contents' && (
        <Contents {...common} section={section} book={book} />
      )}
      {section && panel === 'search' && (
        <BookSearch {...common} section={section} book={book} />
      )}
      {panel === 'marks' && (
        <MarkList {...common} marks={marks} edit={edit} create={() => edit()} />
      )}
      {panel === 'edit' && (
        <MarkEditor
          theme={theme}
          close={common.close}
          position={bookmark.current.position}
          mark={editing}
          passage={passage}
          save={next => {
            const rest = marks.filter(m => m.id !== editing?.id);
            return store.saveMarks(next ? [next, ...rest] : rest);
          }}
        />
      )}
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  screen: { flex: 1 },
  toolbar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
  },
  top: { position: 'absolute', left: 0, right: 0, top: 0 },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  control: {
    minWidth: 48,
    minHeight: 48,
    justifyContent: 'center',
    alignItems: 'center',
  },
  dim: { opacity: 0.35 },
  title: { flex: 1, fontSize: 16, fontWeight: '600', paddingHorizontal: 6 },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 16,
  },
  message: { paddingHorizontal: 16, alignItems: 'center' },
});
