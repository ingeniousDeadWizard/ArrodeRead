import { memo, useMemo, useRef, useEffect } from 'react';
import {
  findNodeHandle,
  Image,
  StyleSheet,
  Text,
  View,
  type TextStyle,
} from 'react-native';
import type { BookSection, BookSpan } from '../documents/NativeBookCatalog';
import type { Theme } from '../theme/themes';
import { readable, type ReaderPreferences, type Mark } from './preferences';
import { location } from './location';
import device from './NativeReaderDevice';
import { textRuns, type Line, type TextRun } from './passages';

type Props = {
  section: BookSection;
  index: number;
  theme: Theme;
  settings: ReaderPreferences;
  font?: string;
  marks: Mark[];
  edit: (mark: Mark) => void;
  width: number;
  lines: Map<number, Line[]>;
  onMeasured: () => void;
  link: (target: string) => void;
  bookId: string;
  fictionBook: boolean;
};

export const BookText = memo(function TextSection({
  section,
  index,
  theme,
  settings: p,
  font,
  marks,
  edit,
  width,
  lines,
  onMeasured,
  link,
  bookId,
  fictionBook,
}: Props) {
  const blocks = useMemo(() => {
    // Body offsets are also used by search and old bookmarks. Present the
    // annotation before zero, then translate back before binding selection.
    const intro = section.annotation ? section.annotation + '\n' : '';
    const text = intro + (section.text ?? '');
    const spans: BookSpan[] = (section.spans ?? []).map(span => ({
      ...span,
      start: span.start + intro.length,
      end: span.end + intro.length,
    }));
    if (intro) spans.push({ start: 0, end: intro.length, kind: 'annotation' });
    for (const mark of marks) {
      const start = mark.start + intro.length;
      if (
        mark.quote &&
        !mark.boxes &&
        location(mark.position).index === index &&
        start >= 0 &&
        text.startsWith(mark.quote, start)
      ) {
        spans.push({
          kind: mark.color ? 'highlight' : 'underline',
          start,
          end: start + mark.quote.length,
          value: mark.id,
        });
      }
    }
    return textRuns(text, spans).map(({ start, runs }, i) => {
      const image = runs[0]?.styles.find(s => s.kind === 'image');
      return {
        start: start - intro.length,
        runs,
        image,
        key: image ? 'image-' + i : String(start),
      };
    });
  }, [section, index, marks]);
  function renderRun(run: TextRun) {
    if (!run.styles.length) return run.text;
    const span: {
      -readonly [K in keyof TextStyle]: TextStyle[K];
    } = {};
    let marked: Mark | undefined;
    let target: string | undefined;
    for (const tag of run.styles) {
      switch (tag.kind) {
        case 'bold':
          span.fontWeight = 'bold';
          break;
        case 'code':
          span.fontFamily = 'monospace';
          break;
        case 'italic':
        case 'quote':
          span.fontStyle = 'italic';
          break;
        case 'underline':
          marked = marks.find(m => m.id === tag.value) ?? marked;
          span.textDecorationLine = 'underline';
          break;
        case 'strike':
          span.textDecorationLine = 'line-through';
          break;
        case 'small':
        case 'sup':
          span.fontSize = p.size * 0.8;
          break;
        case 'link':
          target = tag.value;
          span.color = theme.accent;
          span.textDecorationLine = 'underline';
          break;
        case 'highlight':
          marked = marks.find(m => m.id === tag.value);
          span.backgroundColor = marked?.color;
          span.color =
            marked && readable(marked.color, '#000000') ? '#000000' : '#FFFFFF';
          break;
      }
    }
    return (
      <Text
        key={run.from}
        style={span}
        accessibilityLabel={marked ? 'Edit marked text' : undefined}
        onPress={
          marked ? () => edit(marked!) : target ? () => link(target) : undefined
        }
      >
        {run.text.replace(/\uFFFC/g, '')}
      </Text>
    );
  }

  const metrics = useRef(new Map<string, { y: number; lines: Line[] }>());
  function record(key: string, partial: { y?: number; lines?: Line[] }) {
    const current = metrics.current.get(key) ?? { y: 0, lines: [] };
    metrics.current.set(key, { ...current, ...partial });
  }
  function publish() {
    const measured: Line[] = [];
    for (const b of blocks) {
      const row = metrics.current.get(b.key);
      if (!row) continue;
      if (!row.lines.length)
        measured.push({ start: b.start, y: row.y, image: !!b.image });
      for (const line of row.lines)
        measured.push({ start: line.start, y: row.y + line.y });
    }
    lines.set(index, measured);
    onMeasured();
  }
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(
    () => () => {
      clearTimeout(timer.current);
      lines.delete(index);
    },
    [index, lines],
  );
  function schedule() {
    if (!timer.current)
      timer.current = setTimeout(() => {
        timer.current = undefined;
        publish();
      }, 0);
  }
  return (
    <View style={[styles.section, { paddingHorizontal: p.margin }]}>
      {blocks.map(({ start, runs, image, key }) => {
        const tags = runs[0]?.styles ?? [];
        const has = (kind: string) => tags.some(s => s.kind === kind);
        const heading = has('heading');
        const subtitle = has('subtitle');
        const annotation = has('annotation');
        const centered = subtitle || has('center') || (heading && fictionBook);
        const paragraph =
          fictionBook &&
          !heading &&
          !has('verse') &&
          !has('right') &&
          !has('quote');
        const indent =
          (annotation || paragraph || has('indent')) &&
          !centered &&
          p.align !== 'center'
            ? '\u2003'
            : '';
        const usableWidth = Math.max(1, width - p.margin * 2);
        const style: TextStyle = {
          color: theme.text,
          fontFamily: p.font === 'custom' ? font : p.font,
          fontSize: heading ? p.size * 1.25 : p.size,
          lineHeight: p.size * p.spacing * (heading ? 1.25 : 1),
          marginBottom: p.paragraph,
          textAlign: centered
            ? 'center'
            : has('right')
            ? 'right'
            : (annotation || has('justify')) && p.align === 'left'
            ? 'justify'
            : p.align,
          fontWeight: heading || subtitle ? 'bold' : 'normal',
          fontStyle: annotation ? 'italic' : 'normal',
          marginTop: heading || subtitle ? p.paragraph : 0,
          paddingHorizontal:
            annotation || has('quote') || has('verse') ? p.size * 0.7 : 0,
        };

        return (
          <View
            key={key}
            onLayout={e => {
              record(key, { y: e.nativeEvent.layout.y });
              schedule();
            }}
          >
            {image?.value && (
              <Image
                source={{ uri: image.value }}
                resizeMode="contain"
                fadeDuration={0}
                style={{
                  width: usableWidth,
                  height:
                    image.aspectRatio && image.aspectRatio > 0
                      ? Math.min(
                          usableWidth / image.aspectRatio,
                          usableWidth * 3,
                        )
                      : Math.min(width, 440),
                  marginVertical: p.paragraph,
                }}
              />
            )}
            {!image && (
              <Text
                style={style}
                selectable
                selectionColor={theme.accent + '66'}
                onLayout={event => {
                  const tag = findNodeHandle(event.currentTarget);
                  if (tag != null)
                    device?.bindSelection?.(
                      tag,
                      bookId,
                      index,
                      start - indent.length,
                    );
                }}
                onTextLayout={e => {
                  let cursor = start - indent.length;
                  record(key, {
                    lines: e.nativeEvent.lines.map(row => {
                      const line = { start: Math.max(start, cursor), y: row.y };
                      cursor += row.text.length;
                      return line;
                    }),
                  });
                  schedule();
                }}
              >
                {runs.length === 1 && !runs[0].styles.length
                  ? indent + runs[0].text
                  : [indent, ...runs.map(renderRun)]}
              </Text>
            )}
          </View>
        );
      })}
    </View>
  );
});

const styles = StyleSheet.create({
  section: { paddingVertical: 12 },
});
