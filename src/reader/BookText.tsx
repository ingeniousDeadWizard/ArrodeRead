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
import type { ReaderPreferences, Mark } from './preferences';
import { location } from './location';
import device from './NativeReaderDevice';
import { textRuns, type Line } from './passages';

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
}: Props) {
  const text = section.text ?? '';
  const blocks = useMemo(() => {
    const spans: BookSpan[] = [...(section.spans ?? [])];
    for (const mark of marks) {
      if (
        mark.quote &&
        !mark.boxes &&
        location(mark.position).index === index &&
        text.startsWith(mark.quote, mark.start)
      ) {
        spans.push({
          kind: mark.color ? 'highlight' : 'underline',
          start: mark.start,
          end: mark.start + mark.quote.length,
          value: mark.id,
        });
      }
    }
    return textRuns(text, spans);
  }, [section, index, marks, text]);
  const metrics = useRef(new Map<number, { y: number; lines: Line[] }>());
  function record(start: number, partial: { y?: number; lines?: Line[] }) {
    const current = metrics.current.get(start) ?? { y: 0, lines: [] };
    metrics.current.set(start, { ...current, ...partial });
  }
  function publish() {
    const measured: Line[] = [];
    for (const b of blocks) {
      const row = metrics.current.get(b.start);
      if (!row) continue;
      if (!row.lines.length) measured.push({ start: b.start, y: row.y });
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
      {blocks.map(({ start, runs }) => {
        const image = runs
          .find(r => r.styles.some(s => s.kind === 'image'))
          ?.styles.find(s => s.kind === 'image');
        const tags = runs[0]?.styles ?? [];
        const heading = tags.some(s => s.kind === 'heading');
        const style: TextStyle = {
          color: theme.text,
          fontFamily: p.font === 'custom' ? font : p.font,
          fontSize: heading ? p.size * 1.25 : p.size,
          lineHeight: p.size * p.spacing * (heading ? 1.25 : 1),
          marginBottom: p.paragraph,
          textAlign: tags.some(s => s.kind === 'center') ? 'center' : p.align,
          fontWeight: heading ? 'bold' : 'normal',
        };

        return (
          <View
            key={start}
            onLayout={e => {
              record(start, { y: e.nativeEvent.layout.y });
              schedule();
            }}
          >
            {image?.value && (
              <Image
                source={{ uri: image.value }}
                resizeMode="contain"
                style={{
                  width: width - p.margin * 2,
                  height: Math.min(width, 440),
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
                    device?.bindSelection?.(tag, bookId, index, start);
                }}
                onTextLayout={e => {
                  let cursor = start;
                  record(start, {
                    lines: e.nativeEvent.lines.map(row => {
                      const line = { start: cursor, y: row.y };
                      cursor += row.text.length;
                      return line;
                    }),
                  });
                  schedule();
                }}
              >
                {runs.length === 1 && !runs[0].styles.length
                  ? runs[0].text
                  : runs.map(run => {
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
                          case 'italic':
                          case 'quote':
                            span.fontStyle = 'italic';
                            break;
                          case 'underline':
                            marked =
                              marks.find(m => m.id === tag.value) ?? marked;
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
                            span.color = '#171717';
                            break;
                        }
                      }
                      return (
                        <Text
                          key={run.from}
                          style={span}
                          accessibilityLabel={
                            marked ? 'Edit marked text' : undefined
                          }
                          onPress={
                            marked
                              ? () => edit(marked!)
                              : target
                              ? () => link(target)
                              : undefined
                          }
                        >
                          {run.text.replace(/\uFFFC/g, '')}
                        </Text>
                      );
                    })}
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
