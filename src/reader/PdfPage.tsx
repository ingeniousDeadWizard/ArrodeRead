import { memo, useEffect, useRef, useState } from 'react';
import {
  Image,
  Platform,
  Pressable,
  StyleSheet,
  View,
  type GestureResponderEvent,
} from 'react-native';
import catalog from '../documents/NativeBookCatalog';
import { InkLayer, type useInk } from './BookInk';
import type { Mark } from './marks';
import { location } from './location';
import type { Box, Selection } from './passages';

type Point = [number, number];
export type PageActions = {
  selection?: Selection;
  select: (value: Selection) => void;
  edit: (mark: Mark) => void;
  notify: (message: string) => void;
  dragging: (active: boolean) => void;
};
type Props = PageActions & {
  id: string;
  index: number;
  uri: string;
  width: number;
  height: number;
  scale: number;
  marks: Mark[];
  ink: ReturnType<typeof useInk>;
  retry: (uri: string) => void;
};
function clamp(value: number) {
  return Math.min(1, Math.max(0, value));
}

export const PdfPage = memo(function RenderedPage({
  id,
  index,
  uri,
  width,
  height,
  scale,
  marks,
  ink,
  retry,
  selection,
  select,
  edit,
  notify,
  dragging,
}: Props) {
  const job = useRef(0);
  const active = selection?.index === index ? selection.boxes : undefined;
  const [handle, setHandle] = useState<{ end: boolean; point: Point }>();
  const origin = useRef<Point>([0, 0]);
  useEffect(
    () => () => {
      job.current++;
    },
    [uri],
  );
  async function selectRange(from: Point, to: Point, pageTop: number) {
    const key = ++job.current;
    if (Number(Platform.Version) < 35) {
      notify('PDF text selection needs Android API 35 or newer.');
      return;
    }
    if (!catalog?.selectPdf) {
      notify('Update ArrodeRead to select PDF text.');
      return;
    }
    try {
      const raw = await catalog.selectPdf(id, index, ...from, ...to);
      if (key !== job.current) return;
      if (!raw) {
        notify('No selectable text here. Try a printed word or use Draw.');
        return;
      }
      const result: Pick<Selection, 'boxes' | 'start' | 'text'> =
        JSON.parse(raw);
      if (!result.boxes?.length) return;
      select({
        ...result,
        index,
        anchor: pageTop + result.boxes[0][1] * height * scale,
      });
    } catch {
      if (key === job.current) notify('Couldn’t select that passage.');
    }
  }
  function hold({ nativeEvent: e }: GestureResponderEvent) {
    if (e.touches.length > 1) return;
    const point: Point = [
      clamp(e.locationX / width),
      clamp(e.locationY / height),
    ];
    selectRange(point, point, e.pageY - e.locationY * scale);
  }
  function rect([x, y, right, bottom]: Box, underline = false) {
    return {
      left: x * width,
      top: underline ? bottom * height - 2 : y * height,
      width: (right - x) * width,
      height: underline ? 2 : (bottom - y) * height,
    };
  }
  function grip(end: boolean, boxes: Box[]) {
    const first = boxes[0],
      last = boxes[boxes.length - 1];
    const a: Point = [first[0] + 0.001, (first[1] + first[3]) / 2];
    const b: Point = [last[2] - 0.001, (last[1] + last[3]) / 2];
    const [x, y] = end ? b : a;
    const point = handle?.end === end ? handle.point : [x, y];
    const target = ({ nativeEvent: e }: GestureResponderEvent): Point => [
      clamp(x + (e.pageX - origin.current[0]) / (width * scale)),
      clamp(y + (e.pageY - origin.current[1]) / (height * scale)),
    ];
    function release() {
      setHandle(undefined);
      dragging(false);
    }
    return (
      <View
        testID={end ? 'selection-end' : 'selection-start'}
        style={[
          styles.handle,
          {
            left: point[0] * width - (end ? 12 : 28),
            top: point[1] * height - 6,
          },
        ]}
        onStartShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={({ nativeEvent: e }) => {
          origin.current = [e.pageX, e.pageY];
          dragging(true);
        }}
        onResponderMove={e => setHandle({ end, point: target(e) })}
        onResponderTerminate={release}
        onResponderRelease={e => {
          const next = target(e);
          const top = origin.current[1] - (y * height + 14) * scale;
          release();
          selectRange(end ? a : next, end ? next : b, top);
        }}
      >
        <View pointerEvents="none" style={styles.pin} />
      </View>
    );
  }
  return (
    <View style={[styles.page, { width, height }]}>
      <Pressable
        testID={'pdf-page-' + index}
        accessibilityLabel={'Page ' + (index + 1)}
        accessibilityRole="image"
        delayLongPress={350}
        disabled={ink.drawing}
        onLongPress={hold}
        style={StyleSheet.absoluteFill}
      >
        <Image
          pointerEvents="none"
          source={{ uri }}
          resizeMode="contain"
          fadeDuration={0}
          style={{ width, height }}
          onError={() => retry(uri)}
        />
      </Pressable>
      {marks
        .filter(m => m.boxes && location(m.position).index === index)
        .map(m =>
          m.boxes?.map((box, i) => (
            <Pressable
              key={m.id + '-' + i}
              accessibilityRole="button"
              accessibilityLabel="Edit marked text"
              onPress={() => edit(m)}
              disabled={ink.drawing}
              hitSlop={m.color ? 2 : 7}
              style={[
                styles.box,
                rect(box, !m.color),
                m.color
                  ? { backgroundColor: m.color + '88' }
                  : styles.underline,
              ]}
            />
          )),
        )}
      {active?.map((box, i) => (
        <View
          key={i}
          pointerEvents="none"
          style={[styles.box, rect(box), styles.selected]}
        />
      ))}
      {active && grip(false, active)}
      {active && grip(true, active)}
      <InkLayer page={index} ink={ink} />
    </View>
  );
});
const styles = StyleSheet.create({
  page: { backgroundColor: '#FFFFFF' },
  box: { position: 'absolute' },
  underline: { backgroundColor: '#3973BD' },
  selected: { backgroundColor: '#408BE95C' },
  handle: {
    position: 'absolute',
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pin: {
    width: 17,
    height: 17,
    borderRadius: 10,
    backgroundColor: '#3079CE',
    borderWidth: 1,
    borderColor: '#FFFFFF',
  },
});
