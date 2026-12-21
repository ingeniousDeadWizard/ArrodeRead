import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  type ScrollViewInstance,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import catalog, {
  type BookSection,
  type CatalogBook,
} from '../documents/NativeBookCatalog';
import type { Theme } from '../theme/themes';
import {
  bookmarkAt,
  restoreY,
  windowPlan,
  type Bookmark,
  type Page,
} from './flow';
import { NativeViewport } from './viewport';
import type { Magnification } from './magnification';
import { location } from './location';

import { PdfPage, type PageActions } from './PdfPage';
import type { Pagination } from './pagination';
import { InkLayer, type useInk } from './BookInk';
import { BookText } from './BookText';
import type { Mark, ReaderPreferences } from './preferences';
import { lineAt, characterAt, type Line } from './passages';

type Props = {
  actions: PageActions;
  scroll: RefObject<ScrollViewInstance | null>;
  command: string;
  onScale: (scale: number, active: boolean) => void;
  pagination: Pagination;
  locked: boolean;
  onDrag: () => void;
  settings: ReaderPreferences;
  font?: string;
  marks: Mark[];
  onPosition: (bookmark: Bookmark) => void;
  link: (target: string) => void;
  ink: ReturnType<typeof useInk>;
  pdfText: boolean;
  book: CatalogBook;
  initial: BookSection;
  bookmark: RefObject<Bookmark>;
  theme: Theme;
  width: number;
  zoom: Magnification;
  frameHeight: number;
};

const keepVisible = { minIndexForVisible: 0 };

export const ReadingFlow = memo(function BookFlow({
  actions,
  scroll,
  command,
  onScale,
  pagination,
  locked,
  onDrag,
  book,
  initial,
  bookmark,
  theme,
  width,
  zoom,
  frameHeight,
  settings,
  font,
  marks,
  onPosition,
  link,
  ink,
  pdfText,
}: Props) {
  const transforming = useRef(false);
  const [measuredHeight, setMeasuredHeight] = useState(0);
  // Scale the viewport itself. Its children always lay out at the original
  // width, so line breaks, ink coordinates and virtual page sizes stay fixed.
  const fullHeight = frameHeight || measuredHeight;
  const viewport = fullHeight / zoom.scale;
  const scrollY = useRef(0);
  const previousShift = useRef(zoom.shift);
  const [index, setIndex] = useState(
    () => location(bookmark.current.position).index,
  );
  const [pages, setPages] = useState<Page[]>([
    { index, content: initial, height: 0 },
  ]);
  const [retry, setRetry] = useState<number>();
  const restoring = useRef(true);
  const [moving, setMoving] = useState(false);
  const movingNow = useRef(false);
  const idle = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(idle.current), []);
  function noteMotion() {
    if (!movingNow.current) {
      movingNow.current = true;
      setMoving(true);
    }
    clearTimeout(idle.current);
    idle.current = setTimeout(() => {
      movingNow.current = false;
      setMoving(false);
    }, 160);
  }
  const lines = useRef(new Map<number, Line[]>()).current;
  const [revision, setRevision] = useState(0);
  const onMeasured = useCallback(() => {
    if (restoring.current) setRevision(n => n + 1);
  }, []);
  const count = initial.count;
  const measured = viewport > 0 && pages.every(page => page.height > 0);
  const pdf = book.format === 'PDF';
  const plan = measured
    ? windowPlan(pages, index, count, pdf ? fullHeight * 2 : fullHeight)
    : undefined;
  useLayoutEffect(() => {
    for (const page of pages) {
      if (page.content) pagination.measure(page.index, page.height, fullHeight);
    }
    onPosition(bookmark.current);
  }, [pages, pagination, fullHeight, bookmark, onPosition]);
  const request = retry ?? plan?.load;
  // The isolated renderer skips text extraction during normal page turns.
  // Only request text for the pages in the current window in Text view.
  const textIndex =
    pdf && pdfText
      ? pages.find(
          page =>
            page.index === index &&
            page.content?.imageUri &&
            page.content.text == null,
        )?.index ??
        pages.find(page => page.content?.imageUri && page.content.text == null)
          ?.index
      : undefined;
  const { notify } = actions;
  useEffect(() => {
    if (textIndex == null) return;
    let active = true;
    function settle(text: string, failed = false) {
      if (!active) return;
      if (index === textIndex && !text.trim())
        notify(
          failed
            ? 'Couldn’t load the text for this page.'
            : 'Pages without selectable text stay in page view.',
        );
      // Keep failed pages in image mode and continue with their neighbors.
      setPages(current =>
        current.map(page =>
          page.index === textIndex && page.content
            ? { ...page, content: { ...page.content, text } }
            : page,
        ),
      );
    }
    catalog!.readText(book.id, textIndex).then(
      text => settle(text),
      () => settle('', true),
    );
    return () => {
      active = false;
    };
  }, [book.id, textIndex, notify, index]);
  const imageError = useCallback((uri: string) => {
    setPages(current =>
      current.map(item =>
        item.content?.imageUri === uri ? { ...item, content: undefined } : item,
      ),
    );
  }, []);

  useEffect(() => {
    if (request == null) return;
    let active = true;
    function insert(page: Page) {
      if (!active) return;
      setPages(current => {
        if (current.some(item => item.index === page.index)) {
          return current.map(item =>
            item.index === page.index
              ? { ...item, content: page.content }
              : item,
          );
        }
        if (
          page.index !== current[0].index - 1 &&
          page.index !== current[current.length - 1].index + 1
        )
          return current;
        return page.index < current[0].index
          ? [page, ...current]
          : [...current, page];
      });
      setRetry(undefined);
    }
    catalog!.readSection(book.id, request).then(
      content => insert({ index: request, content, height: 0 }),
      () => insert({ index: request, height: 0 }),
    );
    return () => {
      active = false;
    };
  }, [book.id, request]);

  useLayoutEffect(() => {
    if (!plan) return;
    // Prepending or removing pages above the viewport forces Android to
    // adjust the scroll offset. Delay trimming during a fling, within a
    // small memory bound so rapid scrolling cannot retain an entire PDF.
    if (
      (!moving || pages.length > 10) &&
      (plan.first > 0 || plan.last < pages.length - 1)
    ) {
      setPages(pages.slice(plan.first, plan.last + 1));
    }
    if (!restoring.current) return;
    const position = bookmark.current.position;
    const start = characterAt(position);
    const targetIndex = location(position).index;
    const rows = lines.get(targetIndex);
    const content = pages.find(page => page.index === targetIndex)?.content;
    if (
      start != null &&
      start > 0 &&
      content?.text &&
      !content.imageUri &&
      !rows
    )
      return;
    // Restoring a final line by character alone can leave a few pixels
    // of scroll and turn 100% back into 99% when the book opens again.
    const line =
      bookmark.current.progress < 1 && start != null && rows
        ? lineAt(rows, start, 'start')
        : undefined;
    const target = line
      ? restoreY(pages, targetIndex + ':0', viewport) + line.y
      : restoreY(pages, position, viewport);
    const total = pages.reduce((sum, page) => sum + page.height, 0);
    // Wait for enough content below a saved position to place it at the top.
    if (target + viewport > total && pages[pages.length - 1].index < count - 1)
      return;
    const y = Math.max(0, Math.min(target, total - viewport));
    scrollY.current = y;
    scroll.current?.scrollTo({ y, animated: false });
    restoring.current = false;
    const point = bookmarkAt(pages, count, y, viewport);
    if (point.progress === 1 && !pages[pages.length - 1].content)
      point.progress = (count - 1) / count;
    if (point.progress < 1 && line && point.index === targetIndex)
      point.position += ':' + line.start;
    bookmark.current = point;
    onPosition(point);
  }, [
    bookmark,
    count,
    pages,
    plan,
    viewport,
    revision,
    lines,
    onPosition,
    moving,
    scroll,
  ]);

  useLayoutEffect(() => {
    const delta = zoom.shift - previousShift.current;
    previousShift.current = zoom.shift;
    if (!delta || restoring.current || !viewport) return;
    const total = pages.reduce((sum, page) => sum + page.height, 0);
    scrollY.current = Math.max(
      0,
      Math.min(total - viewport, scrollY.current + delta),
    );
    scroll.current?.scrollTo({ y: scrollY.current, animated: false });
  }, [zoom.shift, viewport, pages, scroll]);

  function measure(page: Page, height: number) {
    if (height === page.height) return;
    if (page.height) restoring.current = true;
    setPages(current =>
      current.map(item =>
        item.index === page.index ? { ...item, height } : item,
      ),
    );
  }

  function track(e: NativeSyntheticEvent<NativeScrollEvent>) {
    if (transforming.current) return;
    const { contentOffset, layoutMeasurement, contentSize } = e.nativeEvent;
    recordPosition(
      contentOffset.y,
      NativeViewport ? viewport : layoutMeasurement?.height || viewport,
      contentSize?.height,
    );
  }
  function recordPosition(y: number, visible: number, contentHeight?: number) {
    if (restoring.current || !visible) return;
    scrollY.current = y;
    noteMotion();
    // While a neighbor is being measured, scroll events still belong
    // to the visible pages and may be the final event of a fling.
    const measuredPages = pages.filter(page => page.height > 0);
    if (!measuredPages.length) return;
    const next = bookmarkAt(measuredPages, count, y, visible, contentHeight);
    if (next.progress === 1 && !measuredPages[measuredPages.length - 1].content)
      next.progress = (count - 1) / count;
    const rows = lines.get(next.index);
    if (rows && next.progress < 1) {
      const local = y - restoreY(measuredPages, next.index + ':0', visible);
      const line = lineAt(rows, local + 1, 'y');
      if (line) next.position += ':' + line.start;
    }
    bookmark.current = next;
    onPosition(next);
    if (next.index !== index) setIndex(next.index);
  }

  const contentView = (
    <ScrollView
      testID="reading-flow"
      ref={scroll}
      style={
        !NativeViewport && frameHeight
          ? [
              styles.viewport,
              {
                width,
                height: viewport,
                transform: [{ translateX: -zoom.left }, { scale: zoom.scale }],
              },
            ]
          : styles.screen
      }
      maintainVisibleContentPosition={keepVisible}
      showsVerticalScrollIndicator={false}
      onLayout={e => {
        if (!frameHeight) setMeasuredHeight(e.nativeEvent.layout.height);
      }}
      scrollEventThrottle={32}
      scrollEnabled={!ink.drawing && !locked}
      onScrollBeginDrag={() => {
        noteMotion();
        onDrag();
      }}
      onScroll={track}
      onScrollEndDrag={track}
      onMomentumScrollEnd={track}
    >
      {pages.map(page => {
        const { content } = page;
        const imageHeight = width / (content?.aspectRatio || 0.707);
        return (
          <View
            key={page.index}
            collapsable={false}
            style={
              page.index === count - 1 && book.readingStatus !== 'finished'
                ? styles.finalPage
                : undefined
            }
            testID={`reading-block-${page.index}`}
            onLayout={e => measure(page, e.nativeEvent.layout.height)}
          >
            {!content ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Retry loading"
                style={styles.retry}
                onPress={() => setRetry(page.index)}
              >
                <Text style={{ color: theme.accent }}>
                  Couldn’t load this part. Tap to retry.
                </Text>
              </Pressable>
            ) : content.imageUri && !(pdfText && content.text?.trim()) ? (
              <PdfPage
                {...actions}
                id={book.id}
                index={page.index}
                uri={content.imageUri}
                width={width}
                height={imageHeight}
                scale={zoom.scale}
                marks={marks}
                ink={ink}
                retry={imageError}
              />
            ) : !content.text && page.index === 0 && book.coverUri ? (
              <View>
                <Image
                  source={{ uri: book.coverUri }}
                  resizeMode="contain"
                  accessibilityLabel="Cover"
                  style={{ width, height: width * 1.4 }}
                />
                <InkLayer page={`text-${page.index}`} ink={ink} />
              </View>
            ) : content.text ? (
              <View>
                <BookText
                  edit={actions.edit}
                  section={content}
                  index={page.index}
                  settings={settings}
                  font={font}
                  theme={theme}
                  width={width}
                  marks={marks}
                  lines={lines}
                  onMeasured={onMeasured}
                  link={link}
                  bookId={book.id}
                />
                <InkLayer page={`text-${page.index}`} ink={ink} />
              </View>
            ) : (
              <View style={styles.space} />
            )}
          </View>
        );
      })}
    </ScrollView>
  );
  if (!NativeViewport) return contentView;
  return (
    <NativeViewport
      collapsable={false}
      style={styles.screen}
      zoomCommand={command}
      gesturesEnabled={!ink.drawing && !locked}
      onViewportChange={({ nativeEvent: { scale, active, offset } }) => {
        transforming.current = active;
        onScale(scale, active);
        if (!active) recordPosition(offset, fullHeight / scale);
      }}
    >
      {contentView}
    </NativeViewport>
  );
});

const styles = StyleSheet.create({
  screen: { flex: 1 },
  viewport: { flexGrow: 0, flexShrink: 0, transformOrigin: 'top left' },
  finalPage: { paddingBottom: 84 },
  space: { height: 24 },
  retry: { padding: 24, alignItems: 'center' },
});
