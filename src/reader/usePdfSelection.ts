import { useEffect, useRef, type RefObject } from 'react';
import { Platform, type GestureResponderEvent } from 'react-native';
import catalog from '../documents/NativeBookCatalog';
import type { Box, Selection } from './passages';

type Point = [number, number];
type Range = { gesture: Drag; point: Point };
type Drag = {
  session: number;
  word?: Box;
  handle: 'word' | 'start' | 'end';
  fixed: Point;
  origin: Point;
  finger: Point;
  pageTop: number;
  last: Point;
};
type Props = {
  session: RefObject<number>;
  id: string;
  index: number;
  width: number;
  height: number;
  scale: number;
  select: (selection: Selection) => void;
  dragging: (active: boolean) => void;
  notify: (message: string) => void;
  active?: Box[];
};

// Keep the entire first word when the drag starts in its middle. If the
// finger moves before the word lookup finishes, the queued move uses its bounds.
function endpoints(d: Drag, point: Point): [Point, Point] {
  if (d.handle === 'start') return [point, d.fixed];
  if (!d.word) return [d.fixed, point];
  const [left, top, right, bottom] = d.word;
  const y = (top + bottom) / 2;
  const before = point[1] < top || (point[1] <= bottom && point[0] < left);
  if (before) return [point, [right - 0.001, y]];
  if (point[1] <= bottom && point[0] <= right) return [d.origin, d.origin];
  return [[left + 0.001, y], point];
}

const clamp = (n: number) => Math.max(0, Math.min(1, n));

export function usePdfSelection({
  session,
  id,
  index,
  width,
  height,
  scale,
  select,
  dragging,
  notify,
  active,
}: Props) {
  const drag = useRef<Drag | undefined>(undefined);
  const pending = useRef<Range | undefined>(undefined);
  const running = useRef(false);
  const generation = useRef(0);

  useEffect(
    () => () => {
      generation.current++;
      pending.current = undefined;
      if (drag.current) dragging(false);
      drag.current = undefined;
    },
    [id, index, width, height, scale, dragging],
  );

  useEffect(() => {
    if (!active && !drag.current) {
      generation.current++;
      pending.current = undefined;
    }
  }, [active]);

  // Android resolves actual words and glyph bounds. Keep at most one lookup
  // in flight and replace queued moves with the latest finger position.
  async function request(range: Range) {
    pending.current = range;
    if (running.current) return;
    running.current = true;
    try {
      while (pending.current) {
        const { gesture, point } = pending.current;
        const { pageTop } = gesture;
        const [from, to] = endpoints(gesture, point);
        pending.current = undefined;
        if (gesture.session !== session.current) continue;
        const job = generation.current;
        try {
          const raw = await catalog!.selectPdf(id, index, ...from, ...to);
          if (job !== generation.current || gesture.session !== session.current)
            continue;
          const result:
            | Pick<Selection, 'boxes' | 'start' | 'text'>
            | undefined = raw ? JSON.parse(raw) : undefined;
          if (result?.boxes?.length && result.text.trim()) {
            const first = result.boxes[0];
            const last = result.boxes[result.boxes.length - 1];
            if (gesture.handle === 'word' && point === gesture.origin)
              gesture.word = first;
            select({
              ...result,
              index,
              anchor: pageTop + first[1] * height * scale,
              bottom: pageTop + last[3] * height * scale,
            });
          } else if (!pending.current && point === gesture.origin) {
            notify('No selectable text here. Hold a printed word or use Draw.');
          }
        } catch {
          if (
            job === generation.current &&
            gesture.session === session.current &&
            !pending.current
          )
            notify('Couldn’t select that passage.');
        }
      }
    } finally {
      running.current = false;
    }
  }

  function begin(
    handle: Drag['handle'],
    origin: Point,
    fixed: Point,
    e: GestureResponderEvent['nativeEvent'],
    pageTop: number,
  ) {
    generation.current++;
    pending.current = undefined;
    drag.current = {
      session: ++session.current,
      handle,
      origin,
      fixed,
      finger: [e.pageX, e.pageY],
      pageTop,
      last: origin,
    };
    dragging(true);
    return drag.current;
  }

  function hold({ nativeEvent: e }: GestureResponderEvent) {
    if (e.touches.length > 1) return;
    if (Number(Platform.Version) < 35) {
      notify('PDF text selection needs Android API 35 or newer.');
      return;
    }
    if (!catalog?.selectPdf) {
      notify('Update ArrodeRead to select PDF text.');
      return;
    }
    const point: Point = [
      clamp(e.locationX / width),
      clamp(e.locationY / height),
    ];
    const pageTop = e.pageY - e.locationY * scale;
    const gesture = begin('word', point, point, e, pageTop);
    request({ gesture, point });
  }

  function move({ nativeEvent: e }: GestureResponderEvent) {
    const d = drag.current;
    if (!d || e.touches?.length > 1) return;
    const point: Point = [
      clamp(d.origin[0] + (e.pageX - d.finger[0]) / (width * scale)),
      clamp(d.origin[1] + (e.pageY - d.finger[1]) / (height * scale)),
    ];
    if (
      Math.hypot(
        (point[0] - d.last[0]) * width,
        (point[1] - d.last[1]) * height,
      ) < 1
    )
      return;
    d.last = point;
    request({ gesture: d, point });
  }

  function release(event?: GestureResponderEvent) {
    if (!drag.current) return;
    if (event && Number.isFinite(event.nativeEvent.pageX)) move(event);
    drag.current = undefined;
    dragging(false);
  }
  function cancel() {
    if (!drag.current) return;
    generation.current++;
    pending.current = undefined;
    release();
  }

  function grip(end: boolean, boxes: Box[]) {
    const first = boxes[0],
      last = boxes[boxes.length - 1];
    const a: Point = [first[0] + 0.001, (first[1] + first[3]) / 2];
    const b: Point = [last[2] - 0.001, (last[1] + last[3]) / 2];
    const box = end ? last : first;
    const left = (end ? box[2] : box[0]) * width - (end ? 12 : 36);
    const top = box[3] * height - 12;
    return {
      left: Math.max(0, Math.min(width - 48, left)),
      top: Math.max(0, Math.min(height - 48, top)),
      start({ nativeEvent: e }: GestureResponderEvent) {
        const y = Math.max(0, Math.min(height - 48, top));
        begin(
          end ? 'end' : 'start',
          end ? b : a,
          end ? a : b,
          e,
          e.pageY - (y + e.locationY) * scale,
        );
      },
    };
  }
  return { hold, move, release, cancel, grip };
}
