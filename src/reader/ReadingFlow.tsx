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
  PixelRatio,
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
  pdfFling,
  pdfPageToRelease,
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

function pdfHeight(width: number, aspectRatio?: number) {
  return PixelRatio.roundToNearestPixel(width / (aspectRatio || 0.707));
}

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
  const selectionSession = useRef(0);
  const [measuredHeight, setMeasuredHeight] = useState(0);
  // Scale the viewport itself. Its children always lay out at the original
  // width, so line breaks, ink coordinates and virtual page sizes stay fixed.
  const fullHeight = frameHeight || measuredHeight;
  const viewport = fullHeight / zoom.scale;
  const scrollY = useRef(0);
  const previousShift = useRef(zoom.shift);
  const [{ index, backwards }, setLocation] = useState(() => ({
    index: location(bookmark.current.position).index,
    backwards: false,
  }));
  const [pages, setPages] = useState<Page[]>([
    { index, content: initial, height: 0 },
  ]);
  const [spaceAbove, setSpaceAbove] = useState(0);
  const [retry, setRetry] = useState<number>();
  const restoring = useRef(true);
  const [moving, setMoving] = useState(false);
  const [fling, setFling] = useState<ReturnType<typeof pdfFling>>();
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
      setFling(undefined);
    }, 160);
  }
  const lines = useRef(new Map<number, Line[]>()).current;
  const [revision, setRevision] = useState(0);
  const onMeasured = useCallback(() => {
    if (restoring.current) setRevision(n => n + 1);
  }, []);
  const count = initial.count;
  const unmeasured = pages.filter(page => !page.height);
  const measured = viewport > 0 && !unmeasured.length;
  const pdf = book.format === 'PDF';
  const imageMode = pdf && !pdfText;
  const topInset = imageMode ? spaceAbove : 0;
  useLayoutEffect(() => {
    setSpaceAbove(0);
  }, [width, imageMode]);
  // Allow a second image to be in layout during a fast forward fling.
  // Never estimate the offset above the reader or a failed page.
  const canPrefetch =
    imageMode &&
    !restoring.current &&
    viewport > 0 &&
    width > 0 &&
    unmeasured.length > 0 &&
    unmeasured.length <= (fling === 'forward' ? 2 : 1) &&
    unmeasured.every(page => !!page.content?.imageUri);
  const pageWindow =
    measured || canPrefetch
      ? windowPlan(
          pages,
          index,
          count,
          pdfText ? fullHeight * 2 : fullHeight,
          imageMode
            ? {
                width,
                backwards: fling ? fling === 'backward' : backwards,
                fast: !!fling,
              }
            : undefined,
        )
      : undefined;
  const plan = measured ? pageWindow : undefined;
  useLayoutEffect(() => {
    if (pdf) return;
    for (const page of pages) {
      if (page.content) pagination.measure(page.index, page.height, fullHeight);
    }
    onPosition(bookmark.current);
  }, [pages, pagination, fullHeight, bookmark, onPosition, pdf]);
  const request = retry ?? pageWindow?.load;
  const release =
    imageMode && pageWindow && retry == null
      ? pdfPageToRelease(pages, pageWindow)
      : undefined;
  const prepend = imageMode && request === pages[0].index - 1;
  const releasedHeight = release === pages[0].index ? pages[0].height : 0;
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
        item.content?.imageUri === uri
          ? {
              ...item,
              failedRatio: item.content.aspectRatio,
              content: undefined,
            }
          : item,
      ),
    );
  }, []);

  useEffect(() => {
    if (request == null) return;
    let active = true;
    function insert(page: Page) {
      if (!active) return;
      // Keep the same coordinates for the pages on screen. Reserve the
      // exact space of released images, then fill it again on reversal.
      if (releasedHeight) setSpaceAbove(top => top + releasedHeight);
      if (prepend) {
        const height = pdfHeight(width, page.content?.aspectRatio);
        page = { ...page, height };
        setSpaceAbove(top =>
          page.index === 0 ? 0 : Math.max(0, top - height),
        );
      }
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
        const kept =
          release == null
            ? current
            : current.filter(item => item.index !== release);
        return page.index < current[0].index
          ? [page, ...kept]
          : [...kept, page];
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
  }, [book.id, request, release, releasedHeight, prepend, width]);

  useLayoutEffect(() => {
    if (!plan) return;
    // PDF images leave the window only as their replacements arrive.
    if (
      !imageMode &&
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
      start !== 0 &&
      content?.text &&
      !content.imageUri &&
      !rows
    )
      return;
    // Restoring a final line by character alone can leave a few pixels
    // of scroll and turn 100% back into 99% when the book opens again.
    const beginning = start === 0 && location(position).offset === 0;
    const line =
      !beginning && bookmark.current.progress < 1 && start != null && rows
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
    scrollY.current = topInset + y;
    scroll.current?.scrollTo({ y: scrollY.current, animated: false });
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
    imageMode,
    topInset,
    scroll,
  ]);

  useLayoutEffect(() => {
    const delta = zoom.shift - previousShift.current;
    previousShift.current = zoom.shift;
    if (!delta || restoring.current || !viewport) return;
    const total = pages.reduce((sum, page) => sum + page.height, 0);
    scrollY.current = Math.max(
      0,
      Math.min(topInset + total - viewport, scrollY.current + delta),
    );
    scroll.current?.scrollTo({ y: scrollY.current, animated: false });
  }, [zoom.shift, viewport, pages, scroll, topInset]);

  function measure(page: Page, height: number) {
    if (height === page.height) return;
    // Yoga rounds the top and bottom separately. After a prepend, the
    // same PDF can measure one device pixel taller. That is not a reflow
    // and must never trigger scrollTo in the middle of a fling.
    if (imageMode && page.height && Math.abs(height - page.height) < 1) return;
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
  function recordPosition(
    offset: number,
    visible: number,
    contentHeight?: number,
  ) {
    if (restoring.current || !visible) return;
    scrollY.current = offset;
    const y = offset - topInset;
    noteMotion();
    // While a neighbor is being measured, scroll events still belong
    // to the visible pages and may be the final event of a fling.
    const measuredPages = pages.filter(page => page.height > 0);
    if (!measuredPages.length) return;
    const next = bookmarkAt(
      measuredPages,
      count,
      y,
      visible,
      contentHeight == null ? undefined : contentHeight - topInset,
    );
    if (next.progress === 1 && !measuredPages[measuredPages.length - 1].content)
      next.progress = (count - 1) / count;
    const rows = lines.get(next.index);
    if (rows && next.progress < 1) {
      const local = y - restoreY(measuredPages, next.index + ':0', visible);
      const line = lineAt(rows, local + 1, 'y');
      if (line && !line.image) next.position += ':' + line.start;
    }
    bookmark.current = next;
    onPosition(next);
    if (next.index !== index)
      setLocation({ index: next.index, backwards: next.index < index });
  }

  // Only upgrade visible pages after zoom and scroll settle. A normal
  // resolution page remains underneath until the detailed image is ready.
  const visibleDetail = new Set<number>();
  if (pdf && !pdfText && zoom.scale > 1) {
    let top = topInset;
    for (const page of pages) {
      if (top >= scrollY.current + viewport || visibleDetail.size === 2) break;
      top += page.height;
      if (top > scrollY.current) visibleDetail.add(page.index);
    }
  }
  const contentView = (
    <ScrollView
      testID="reading-flow"
      ref={scroll}
      contentContainerStyle={topInset ? { paddingTop: topInset } : undefined}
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
        selectionSession.current++;
        setFling(undefined);
        noteMotion();
        onDrag();
      }}
      onScroll={track}
      onScrollEndDrag={event => {
        track(event);
        if (imageMode && !restoring.current) {
          setFling(pdfFling(event.nativeEvent.velocity?.y ?? 0, viewport));
        }
      }}
      onMomentumScrollEnd={track}
    >
      {pages.map(page => {
        const { content } = page;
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
                style={[
                  styles.retry,
                  imageMode && { height: pdfHeight(width, page.failedRatio) },
                ]}
                onPress={() => setRetry(page.index)}
              >
                <Text style={{ color: theme.accent }}>
                  Couldn’t load this part. Tap to retry.
                </Text>
              </Pressable>
            ) : content.imageUri && !(pdfText && content.text?.trim()) ? (
              <PdfPage
                {...actions}
                divider={page.index < count - 1}
                session={selectionSession}
                selection={
                  actions.selection?.index === page.index
                    ? actions.selection
                    : undefined
                }
                detail={visibleDetail.has(page.index)}
                moving={moving && visibleDetail.has(page.index)}
                id={book.id}
                index={page.index}
                uri={content.imageUri}
                width={width}
                height={pdfHeight(width, content.aspectRatio)}
                scale={zoom.scale}
                marks={marks}
                ink={ink}
                retry={imageError}
              />
            ) : page.index === 0 &&
              book.coverUri &&
              !content.annotation &&
              !content.spans?.some(span => span.kind === 'image') &&
              !content.text?.replace(/[\s\u200b\ufffc]/g, '') ? (
              <View>
                <Image
                  source={{ uri: book.coverUri }}
                  resizeMode="contain"
                  accessibilityLabel="Cover"
                  style={{ width, height: width * 1.4 }}
                />
                <InkLayer page={`text-${page.index}`} ink={ink} />
              </View>
            ) : content.text || content.spans?.length || content.annotation ? (
              <View>
                <BookText
                  fictionBook={
                    book.format === 'FB2' || book.format === 'FB2.ZIP'
                  }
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
        if (active) selectionSession.current++;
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
  retry: { padding: 24, alignItems: 'center', justifyContent: 'center' },
});
