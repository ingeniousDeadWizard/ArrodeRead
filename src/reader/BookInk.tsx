import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { QuickPress } from '../components/QuickPress';
import type { Theme } from '../theme/themes';
import device from './NativeReaderDevice';
import { readerStorage } from './marks';

const tools = [
  'Pen',
  'Highlight',
  'Underline',
  'Strike',
  'Arrow',
  'Rectangle',
  'Ellipse',
  'Star',
  'Eraser',
];
const colors = [
  '#FFE25C',
  '#68DEAC',
  '#65C5FF',
  '#FC8AB7',
  '#FF973B',
  '#ED4747',
  '#19191B',
];
// Existing PDF keys use the zero-based page. Reflowable blocks have a
// separate coordinate space, including the optional PDF text view.
type InkPage = number | `text-${number}`;
type Change = { page: InkPage; stroke: string };
type History = { undo: Change[]; redo: Change[] };
const key = (book: string, page: InkPage) => 'ink-' + book + '-' + page;
export function useInk(book: string, warn: (message: string) => void) {
  const [drawing, setDrawing] = useState(false);
  const [tool, setTool] = useState('Pen');
  const [shade, setShade] = useState(colors[4]);
  const [weight, setWeight] = useState(3);
  const [history, setHistory] = useState<History>({ undo: [], redo: [] });
  const [pages, setPages] = useState<Partial<Record<InkPage, string[]>>>({});
  const data = useRef<Partial<Record<InkPage, string[]>>>({});
  const pending = useRef(Promise.resolve());
  const load = useCallback(
    async (page: InkPage) => {
      if (data.current[page]) return true;
      try {
        const name = key(book, page);
        const raw = (await readerStorage.getMany([name]))[name];
        const strokes: string[] = JSON.parse(raw || '[]');
        if (!Array.isArray(strokes) || strokes.some(s => typeof s !== 'string'))
          throw new Error();
        data.current[page] = strokes;
        // Blank pages do not need a canvas. Avoid invalidating every
        // mounted page for each empty storage read during a PDF fling.
        if (strokes.length) setPages({ ...data.current });
        return true;
      } catch {
        warn('Couldn’t open the drawings on this page.');
        return false;
      }
    },
    [book, warn],
  );
  const change = useCallback(
    ({ page, stroke }: Change, remove: boolean) => {
      const before = data.current[page];
      if (!before) return;
      const paths = remove ? before.slice(0, -1) : [...before, stroke];
      data.current[page] = paths;
      setPages({ ...data.current });
      pending.current = pending.current
        .then(() =>
          readerStorage.setMany({ [key(book, page)]: JSON.stringify(paths) }),
        )
        .catch(() => warn('Couldn’t save this drawing. Check device storage.'));
    },
    [book, warn],
  );
  const add = useCallback(
    (page: InkPage, stroke: string) => {
      const item = { page, stroke };
      change(item, false);
      setHistory(h => ({ undo: [...h.undo.slice(-99), item], redo: [] }));
    },
    [change],
  );
  const step = useCallback(
    (back: boolean) => {
      const { undo, redo } = history;
      const from = back ? undo : redo;
      const item = from[from.length - 1];
      if (!item) return;
      change(item, back);
      setHistory(
        back
          ? { undo: undo.slice(0, -1), redo: [...redo, item] }
          : { undo: [...undo, item], redo: redo.slice(0, -1) },
      );
    },
    [change, history],
  );
  return useMemo(
    () => ({
      pages,
      load,
      add,
      step,
      history,
      tool,
      setTool,
      shade,
      setShade,
      weight,
      setWeight,
      drawing,
      setDrawing,
    }),
    [pages, load, add, step, history, tool, shade, weight, drawing],
  );
}
type Ink = ReturnType<typeof useInk>;
export function InkLayer({ ink, page }: { ink: Ink; page: InkPage }) {
  const { load } = ink;
  const [loaded, setLoaded] = useState<InkPage>();
  useEffect(() => {
    if (!device?.bindSelection) return;
    let active = true;
    load(page).then(ok => {
      if (active && ok) setLoaded(page);
    });
    return () => {
      active = false;
    };
  }, [load, page]);
  const paths =
    ink.pages[page] ?? (ink.drawing && loaded === page ? [] : undefined);
  if (!paths || (!ink.drawing && !paths.length)) return null;
  const Canvas: typeof import('./ArrodeInkNativeComponent').default =
    require('./ArrodeInkNativeComponent').default;
  return (
    <Canvas
      style={StyleSheet.absoluteFill}
      pointerEvents={ink.drawing ? 'auto' : 'none'}
      paths={'[' + paths.join(',') + ']'}
      tool={ink.drawing ? ink.tool : ''}
      weight={ink.weight}
      shade={ink.shade}
      onStroke={e => ink.add(page, e.nativeEvent.stroke)}
    />
  );
}
export function InkTools({ ink, theme }: { ink: Ink; theme: Theme }) {
  function button(
    label: string,
    press: () => void,
    active = false,
    disabled = false,
  ) {
    return (
      <QuickPress
        key={label}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ selected: active, disabled }}
        onPress={press}
        disabled={disabled}
        style={({ pressed }) => [
          styles.tool,
          (active || pressed) && { backgroundColor: theme.background },
          disabled && styles.muted,
        ]}
      >
        <Text style={{ color: active ? theme.accent : theme.text }}>
          {label}
        </Text>
      </QuickPress>
    );
  }
  return (
    <View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        {tools.map(t => button(t, () => ink.setTool(t), ink.tool === t))}
      </ScrollView>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        {colors.map(shade => (
          <QuickPress
            key={shade}
            accessibilityRole="radio"
            accessibilityLabel={'Ink ' + shade}
            accessibilityState={{ checked: ink.shade === shade }}
            style={styles.circle}
            onPress={() => ink.setShade(shade)}
          >
            <View
              style={[
                styles.color,
                {
                  backgroundColor: shade,
                  borderColor: ink.shade === shade ? theme.text : theme.surface,
                },
              ]}
            />
          </QuickPress>
        ))}
      </ScrollView>
      <View style={styles.row}>
        {button('Width ' + ink.weight, () =>
          ink.setWeight(ink.weight === 3 ? 6 : ink.weight === 6 ? 1 : 3),
        )}
        {button('Undo', () => ink.step(true), false, !ink.history.undo.length)}
        {button('Redo', () => ink.step(false), false, !ink.history.redo.length)}
        {button('Done', () => ink.setDrawing(false), true)}
      </View>
    </View>
  );
}
const styles = StyleSheet.create({
  tool: {
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: 12,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-around',
  },
  color: { width: 30, height: 30, borderRadius: 15, borderWidth: 3 },
  circle: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  muted: { opacity: 0.4 },
});
