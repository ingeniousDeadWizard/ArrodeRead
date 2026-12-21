import { QuickPress } from '../components/QuickPress';
import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  AccessibilityInfo,
  Animated,
  ActivityIndicator,
  AppState,
  BackHandler,
  Platform,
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
import { SelectionMenu } from './SelectionMenu';
import { Pagination } from './pagination';
import { ProgressControl } from './ProgressControl';
import { useAnnotations } from './useAnnotations';
import { UndoBookmark } from '../components/UndoBookmark';
import { InkTools, useInk } from './BookInk';
import { displayPercent, location } from './location';
import type { Bookmark } from './flow';
import { ReadingFlow } from './ReadingFlow';
import { readingColors, useReaderPreferences, type Mark } from './preferences';
import { ReadingBrightness } from './ReadingBrightness';
import { ReadingSettings } from './ReadingSettings';
import { Contents, BookSearch, MarkList, MarkEditor } from './ReaderPanels';
import { ReaderStatus } from './ReaderStatus';
import { positionFor, type Passage } from './passages';
import { useReadingGestures } from './useReadingGestures';
import device from './NativeReaderDevice';

type Props = {
  book: CatalogBook;
  theme: Theme;
  close: () => void;
  onFinished: () => Promise<void>;
  onSaved: (
    id: string,
    position: string,
    progress: number,
    seconds: number,
    openedAt: number,
  ) => void;
};
type Panel =
  | 'brightness'
  | 'appearance'
  | 'contents'
  | 'marks'
  | 'edit'
  | 'search';

export function ReaderScreen({
  book,
  theme,
  close,
  onSaved,
  onFinished,
}: Props) {
  const { width, height, fontScale } = useWindowDimensions();
  const pdf = book.format === 'PDF';
  const store = useReaderPreferences(book.id);
  const { update, marks, ready, setWarning, flush } = store;
  const [panel, setPanel] = useState<Panel>();
  const quickLight = panel === 'brightness';
  const closePanel = useCallback(() => {
    flush();
    setPanel(undefined);
  }, [flush]);
  // Keep the slider responsive while a large chapter is reflowing.
  const deferred = useDeferredValue(store.settings);
  const settings = panel === 'appearance' ? deferred : store.settings;
  const [pdfText, setPdfText] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [frame, setFrame] = useState({ width: 0, height: 0 });
  const pdfPage = pdf && !pdfText;
  const pageTheme = useMemo(
    () =>
      pdfPage
        ? readingColors(theme, { ...settings, palette: 'Light' })
        : readingColors(theme, settings),
    [theme, settings, pdfPage],
  );
  const [visible, setVisible] = useState(false);
  const ink = useInk(book.id, setWarning);
  const { drawing, setDrawing } = ink;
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
  const edit = useCallback((mark?: Mark, selection?: Passage) => {
    setVisible(false);
    setPassage(selection);
    setEditing(mark);
    setPanel('edit');
  }, []);
  const {
    current,
    refresh,
    toggle,
    notice,
    notify,
    selection,
    setSelection,
    dismiss,
    apply,
  } = useAnnotations(book.id, pdf, bookmark, store, edit);
  const [status, setStatus] = useState({
    pages: { page: 1, total: 1, estimated: !pdf },
    percent: displayPercent(bookmark.current.progress),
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
    drawing ||
    screenReader ||
    (visible && !selection) ||
    error ||
    saveError ||
    !!store.warning;
  const pageWidth = frame.width || width;
  const pageHeight = frame.height || height;
  // In landscape Android can put the navigation bar on the side.
  // Revealing it changes the book width and resets zoom. Keep the window
  // immersive and toggle only the two overlays on a page tap.
  const immersive = pageWidth > pageHeight || !controls;
  const clearSelection = useCallback(() => {
    if (selection) dismiss();
  }, [selection, dismiss]);
  const gestures = useReadingGestures(
    pageWidth,
    pdfPage,
    () => {
      if (selection) {
        dismiss();
        return;
      }
      notice?.dismiss();
      setVisible(v => !v);
    },
    clearSelection,
  );
  const { cancelTap, zoom, pinching, reset } = gestures;
  const startDrag = useCallback(() => {
    cancelTap();
    clearSelection();
  }, [cancelTap, clearSelection]);
  const editMarkedText = useCallback(
    (mark: Mark) => {
      cancelTap();
      dismiss();
      edit(mark);
    },
    [cancelTap, dismiss, edit],
  );
  // Progress updates should redraw the status bar without rebuilding the book.
  const pageActions = useMemo(
    () => ({
      selection,
      select: setSelection,
      notify,
      dragging: setDragging,
      edit: editMarkedText,
    }),
    [selection, setSelection, notify, editMarkedText],
  );
  const count = section?.count ?? 0;
  const layoutKey = [
    pageWidth,
    pageHeight,
    fontScale,
    settings.font,
    store.font,
    settings.size,
    settings.spacing,
    settings.paragraph,
    settings.margin,
    settings.align,
  ].join('|');
  const measures = useRef<{ key: string; pages: Pagination } | undefined>(
    undefined,
  );
  if (count && measures.current?.key !== layoutKey)
    measures.current = { key: layoutKey, pages: new Pagination(count, pdf) };
  const pagination = measures.current?.pages;
  const onPosition = useCallback(
    (point: Bookmark) => {
      refresh(point.position);
      const paginationForBook = measures.current?.pages;
      if (!paginationForBook) return;
      const percent = displayPercent(
        paginationForBook.progress(point.position, point.progress),
      );
      const pages = paginationForBook.at(point.position, point.progress === 1);
      setStatus(prev =>
        prev.pages.page === pages.page &&
        prev.pages.total === pages.total &&
        prev.pages.estimated === pages.estimated &&
        prev.percent === percent
          ? prev
          : { pages, percent },
      );
    },
    [refresh],
  );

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
        immersive,
        settings.awake,
        settings.brightness,
        settings.orientation,
      )
      .catch(() => setWarning('Display controls are unavailable.'));
  }, [
    ready,
    immersive,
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
      const { position, progress: original } = bookmark.current;
      const progress =
        measures.current?.pages.progress(position, original) ?? original;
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

  async function complete() {
    if (leaving) return;
    setLeaving(true);
    if (await save(false)) {
      await onFinished();
      close();
    } else setLeaving(false);
  }

  const finish = useCallback(async () => {
    if (leaving) return;
    setLeaving(true);
    if (await save(false)) close();
    else setLeaving(false);
  }, [leaving, save, close]);
  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      if (quickLight) closePanel();
      else if (selection) dismiss();
      else if (drawing) setDrawing(false);
      else if (pdfText) {
        reset();
        setPdfText(false);
      } else finish();
      return true;
    });
    return () => back.remove();
  }, [
    finish,
    drawing,
    setDrawing,
    pdfText,
    selection,
    dismiss,
    reset,
    quickLight,
    closePanel,
  ]);

  const go = useCallback(
    async (position: string, fragment = '') => {
      if (leaving) return;
      setPanel(undefined);
      setLeaving(true);
      if (await save(false)) {
        reset();
        setSection(undefined);
        setError(false);
        setTarget({ position, fragment });
        setVisible(false);
      }
      setLeaving(false);
    },
    [leaving, save, reset],
  );

  const link = useCallback(
    (href: string) => {
      const [index, fragment] = href.split('#');
      setReturnTo(bookmark.current.position);
      go(positionFor(Number(index)), fragment);
    },
    [go],
  );

  function control(
    label: string,
    icon: IconName | undefined,
    action: () => void,
    disabled = false,
    caption?: string,
  ) {
    return (
      <QuickPress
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
        {caption && (
          <Text style={[styles.caption, { color: theme.text }]}>{caption}</Text>
        )}
      </QuickPress>
    );
  }
  const common = { theme, go, close: closePanel };
  // Rounded percentages are for labels only. A one-percent step can span
  // several PDF pages, so place the thumb at the actual reading position.
  const exactProgress =
    pagination?.progress(
      bookmark.current.position,
      bookmark.current.progress,
    ) ?? bookmark.current.progress;
  const atEnd =
    !!section && status.percent === 100 && book.readingStatus !== 'finished';
  function corner() {
    return control(
      current ? 'Remove bookmark' : 'Add bookmark',
      current ? 'marked' : 'bookmark',
      () => toggle(bookmark.current.position),
    );
  }
  return (
    <SafeAreaView
      style={[styles.screen, { backgroundColor: pageTheme.background }]}
      edges={pdfPage ? [] : ['left', 'right']}
    >
      <StatusBar
        hidden={immersive}
        barStyle={theme.dark ? 'light-content' : 'dark-content'}
      />
      <View
        style={[styles.screen, styles.clip]}
        onLayout={e => {
          const layout = e.nativeEvent.layout;
          setFrame({ width: layout.width, height: layout.height });
        }}
        testID="reader-surface"
        {...(drawing || dragging ? {} : gestures.handlers)}
      >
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
        ) : !section || !ready || !pagination ? (
          <ActivityIndicator
            style={styles.screen}
            color={pageTheme.accent}
            accessibilityLabel="Opening book"
          />
        ) : (
          <ReadingFlow
            pagination={pagination}
            scroll={gestures.scroll}
            command={gestures.command}
            onScale={gestures.nativeScale}
            locked={dragging || pinching}
            onDrag={startDrag}
            actions={pageActions}
            book={book}
            theme={pageTheme}
            zoom={zoom}
            frameHeight={frame.height}
            width={pageWidth}
            initial={section}
            bookmark={bookmark}
            settings={settings}
            font={store.font}
            marks={marks}
            onPosition={onPosition}
            link={link}
            ink={ink}
            pdfText={pdfText}
          />
        )}
      </View>
      {!controls && current && !notice?.undo && (
        <View style={[styles.corner, { backgroundColor: pageTheme.surface }]}>
          {corner()}
        </View>
      )}
      {!controls && atEnd && (
        <View style={[styles.end, { backgroundColor: theme.surface }]}>
          {control('Mark as finished', undefined, complete)}
        </View>
      )}
      {controls && panel !== 'appearance' && (
        <>
          {quickLight && (
            <QuickPress
              accessibilityLabel="Close brightness"
              accessibilityRole="button"
              style={StyleSheet.absoluteFill}
              onPress={closePanel}
            />
          )}
          <SafeAreaView
            edges={['top', 'left', 'right']}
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
              {device &&
                !drawing &&
                control('Brightness', 'brightness', () => {
                  if (quickLight) closePanel();
                  else setPanel('brightness');
                })}
              {control('Reading settings', 'settings', () =>
                setPanel('appearance'),
              )}
              {section && !notice?.undo && corner()}
            </View>
            {quickLight && (
              <ReadingBrightness
                theme={theme}
                value={store.settings.brightness}
                change={(brightness, preview) =>
                  update({ brightness }, preview)
                }
              />
            )}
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
          {section && pagination && !quickLight && (
            <SafeAreaView
              edges={['bottom', 'left', 'right']}
              style={[styles.bottom, { backgroundColor: theme.surface }]}
            >
              {drawing ? (
                <InkTools ink={ink} theme={theme} />
              ) : (
                <>
                  {atEnd && control('Mark as finished', undefined, complete)}
                  {settings.status === 'Details' && (
                    <ReaderStatus
                      theme={theme}
                      settings={settings}
                      progress={exactProgress}
                      pages={status.pages}
                      seconds={savedSeconds}
                    />
                  )}
                  {settings.status !== 'Hidden' && (
                    <ProgressControl
                      theme={theme}
                      pagination={pagination}
                      pages={status.pages}
                      progress={exactProgress}
                      jump={position => {
                        setReturnTo(bookmark.current.position);
                        return go(position);
                      }}
                    />
                  )}
                  <View style={styles.toolbar}>
                    {returnTo &&
                      control('Back to passage', 'back', () => {
                        go(returnTo);
                        setReturnTo(undefined);
                      })}
                    {control(
                      pdf ? 'Go to page' : 'Chapters and pages',
                      'menu',
                      () => setPanel('contents'),
                      false,
                      pdf ? 'Pages' : 'Chapters',
                    )}
                    {control(
                      'Search in book',
                      'search',
                      () => setPanel('search'),
                      !catalog?.readText ||
                        (pdf && Number(Platform.Version) < 35),
                      'Search',
                    )}
                    {control(
                      'Highlights and notes',
                      'quotes',
                      () => setPanel('marks'),
                      false,
                      'Highlights',
                    )}
                    {pdf &&
                      Number(Platform.Version) >= 35 &&
                      control(
                        pdfText ? 'Page view' : 'Text view',
                        undefined,
                        () => {
                          reset();
                          setPdfText(v => !v);
                        },
                      )}
                    {control(
                      'Draw',
                      'pen',
                      () => {
                        if (!device?.bindSelection) {
                          setWarning(
                            'Update the Android app to use drawing tools.',
                          );
                          return;
                        }
                        dismiss();
                        setDrawing(true);
                      },
                      false,
                      'Draw',
                    )}
                  </View>
                </>
              )}
            </SafeAreaView>
          )}
        </>
      )}
      {selection && !panel && !drawing && !dragging && (
        <SelectionMenu
          theme={theme}
          selection={selection}
          choose={(action, color) => apply(selection, action, color)}
          close={dismiss}
        />
      )}
      <UndoBookmark theme={theme} action={notice?.undo} />
      {notice && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.toast,
            controls ? styles.raisedToast : styles.lowToast,
            {
              opacity: notice.opacity,
              backgroundColor: theme.surface,
            },
          ]}
        >
          <Text accessibilityLiveRegion="polite" style={{ color: theme.text }}>
            {notice.message}
          </Text>
        </Animated.View>
      )}
      {panel === 'appearance' && (
        <ReadingSettings
          theme={theme}
          pdf={pdfPage}
          settings={store.settings}
          update={update}
          font={store.font}
          setFont={store.setFont}
          close={closePanel}
        />
      )}
      {section && pagination && panel === 'contents' && (
        <Contents
          {...common}
          section={section}
          book={book}
          pagination={pagination}
          bookmarks={marks.filter(m => m.kind === 'bookmark')}
        />
      )}
      {section && panel === 'search' && (
        <BookSearch {...common} section={section} book={book} />
      )}
      {panel === 'marks' && (
        <MarkList
          {...common}
          marks={marks.filter(m => m.kind !== 'bookmark')}
          edit={edit}
        />
      )}
      {panel === 'edit' && (
        <MarkEditor
          theme={theme}
          close={common.close}
          position={bookmark.current.position}
          mark={editing}
          passage={passage}
          save={async next => {
            notify('');
            const rest = marks.filter(m => m.id !== editing?.id);
            const saved = await store.saveMarks(next ? [next, ...rest] : rest);
            if (saved && !next)
              notify('Mark deleted.', {
                hint: 'Restore mark',
                perform: async () => {
                  if (await store.saveMarks(marks)) notify('Action cancelled.');
                },
              });
            return saved;
          }}
        />
      )}
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  screen: { flex: 1 },
  clip: { overflow: 'hidden' },
  corner: {
    position: 'absolute',
    right: 6,
    top: 6,
    opacity: 0.62,
    borderRadius: 20,
  },
  end: {
    position: 'absolute',
    bottom: 22,
    alignSelf: 'center',
    borderRadius: 30,
    paddingHorizontal: 22,
    elevation: 4,
  },
  lowToast: { bottom: 76 },
  raisedToast: { bottom: 166 },
  toast: {
    position: 'absolute',
    alignSelf: 'center',
    padding: 12,
    borderRadius: 14,
    elevation: 4,
  },
  toolbar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
  },
  top: { position: 'absolute', left: 0, right: 0, top: 0 },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  caption: { fontSize: 11, fontWeight: '500' },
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
