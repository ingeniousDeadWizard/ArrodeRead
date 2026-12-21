import {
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
import { location } from './location';

import { BookText } from './BookText';
import type { Mark, ReaderPreferences } from './preferences';
import { lineAt, characterAt, type Line, type Passage } from './passages';

type Props = {
  settings: ReaderPreferences;
  font?: string;
  marks: Mark[];
  onPosition: (bookmark: Bookmark) => void;
  link: (target: string) => void;
  annotate: (passage: Passage) => void;
  book: CatalogBook;
  initial: BookSection;
  bookmark: RefObject<Bookmark>;
  theme: Theme;
  width: number;
  zoom: number;
};

const keepVisible = { minIndexForVisible: 0 };

export function ReadingFlow({
  book,
  initial,
  bookmark,
  theme,
  width,
  zoom,
  settings,
  font,
  marks,
  onPosition,
  link,
  annotate,
}: Props) {
  const scroll = useRef<ScrollViewInstance>(null);
  const [viewport, setViewport] = useState(0);
  const [index, setIndex] = useState(
    () => location(bookmark.current.position).index,
  );
  const [pages, setPages] = useState<Page[]>([
    { index, content: initial, height: 0 },
  ]);
  const [retry, setRetry] = useState<number>();
  const restoring = useRef(true);
  const lines = useRef(new Map<number, Line[]>()).current;
  const [revision, setRevision] = useState(0);
  const onMeasured = useCallback(() => {
    if (restoring.current) setRevision(n => n + 1);
  }, []);
  const count = initial.count;
  const measured = viewport > 0 && pages.every(page => page.height > 0);
  const plan = measured ? windowPlan(pages, index, count, viewport) : undefined;
  const request = retry ?? plan?.load;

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
    if (plan.first > 0 || plan.last < pages.length - 1) {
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
    const line =
      start != null && rows ? lineAt(rows, start, 'start') : undefined;
    const target = line
      ? restoreY(pages, targetIndex + ':0', viewport) + line.y
      : restoreY(pages, position, viewport);
    const total = pages.reduce((sum, page) => sum + page.height, 0);
    // Wait for enough content below a saved position to place it at the top.
    if (target + viewport > total && pages[pages.length - 1].index < count - 1)
      return;
    const y = Math.max(0, Math.min(target, total - viewport));
    if (y > 0) scroll.current?.scrollTo({ y, animated: false });
    restoring.current = false;
    const point = bookmarkAt(pages, count, y, viewport);
    if (line && point.index === targetIndex) point.position += ':' + line.start;
    bookmark.current = point;
    onPosition(point);
  }, [bookmark, count, pages, plan, viewport, revision, lines, onPosition]);

  function measure(page: Page, height: number) {
    if (height === page.height) return;
    if (page.height) restoring.current = true;
    setPages(current =>
      current.map(item =>
        item.index === page.index ? { ...item, height } : item,
      ),
    );
  }

  const pageWidth = width * (1 + zoom * 0.5);
  return (
    <ScrollView
      testID="reading-flow"
      ref={scroll}
      style={styles.screen}
      maintainVisibleContentPosition={keepVisible}
      showsVerticalScrollIndicator={false}
      onLayout={e => setViewport(e.nativeEvent.layout.height)}
      scrollEventThrottle={32}
      onScroll={e => {
        if (!measured || restoring.current) return;
        const next = bookmarkAt(
          pages,
          count,
          e.nativeEvent.contentOffset.y,
          viewport,
        );
        const rows = lines.get(next.index);
        if (rows) {
          const local =
            e.nativeEvent.contentOffset.y -
            restoreY(pages, next.index + ':0', viewport);
          const line = lineAt(rows, local + 1, 'y');
          if (line) next.position += ':' + line.start;
        }
        bookmark.current = next;
        onPosition(next);
        if (next.index !== index) setIndex(next.index);
      }}
    >
      {pages.map(page => {
        const { content } = page;
        const imageHeight = pageWidth / (content?.aspectRatio || 0.707);
        return (
          <View
            key={page.index}
            collapsable={false}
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
            ) : content.imageUri ? (
              <ScrollView
                horizontal
                nestedScrollEnabled
                scrollEnabled={zoom > 0}
                style={{ height: imageHeight }}
              >
                <Image
                  source={{ uri: content.imageUri }}
                  resizeMode="contain"
                  accessibilityLabel={`Page ${page.index + 1}`}
                  style={{ width: pageWidth, height: imageHeight }}
                  onError={() =>
                    setPages(current =>
                      current.map(item =>
                        item.content?.imageUri === content.imageUri
                          ? { ...item, content: undefined }
                          : item,
                      ),
                    )
                  }
                />
              </ScrollView>
            ) : !content.text && page.index === 0 && book.coverUri ? (
              <Image
                source={{ uri: book.coverUri }}
                resizeMode="contain"
                accessibilityLabel="Cover"
                style={{ width, height: width * 1.4 }}
              />
            ) : content.text ? (
              <BookText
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
                annotate={annotate}
              />
            ) : (
              <View style={styles.space} />
            )}
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  space: { height: 24 },
  retry: { padding: 24, alignItems: 'center' },
});
