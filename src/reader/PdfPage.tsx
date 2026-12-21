import { memo, useEffect, useState, type RefObject } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import catalog from '../documents/NativeBookCatalog';
import { InkLayer, type useInk } from './BookInk';
import type { Mark } from './marks';
import { location } from './location';
import type { Box, Selection } from './passages';
import { usePdfSelection } from './usePdfSelection';

export type PageActions = {
  selection?: Selection;
  select: (value: Selection) => void;
  edit: (mark: Mark) => void;
  notify: (message: string) => void;
  dragging: (active: boolean) => void;
};
type Props = PageActions & {
  session: RefObject<number>;
  id: string;
  index: number;
  uri: string;
  width: number;
  height: number;
  divider: boolean;
  scale: number;
  moving: boolean;
  detail: boolean;
  marks: Mark[];
  ink: ReturnType<typeof useInk>;
  retry: (uri: string) => void;
};

// Shared pages carry an opaque handle. Keep image files working on older
// Android versions and while Metro is connected to a previous build.
function PageImage({
  uri,
  missing,
  size,
}: {
  uri: string;
  missing?: (uri: string) => void;
  size?: { width: number; height: number };
}) {
  if (uri.startsWith('arrode-pdf:')) {
    const NativeImage: typeof import('./ArrodePdfImageNativeComponent').default =
      require('./ArrodePdfImageNativeComponent').default;
    return (
      <NativeImage
        pointerEvents="none"
        style={StyleSheet.absoluteFill}
        pageToken={uri}
        onPageMissing={event => missing?.(event.nativeEvent.token)}
      />
    );
  }
  return (
    <Image
      pointerEvents="none"
      source={{ uri }}
      resizeMethod={size ? 'auto' : 'scale'}
      resizeMode="contain"
      fadeDuration={0}
      style={size ?? StyleSheet.absoluteFill}
      onError={() => missing?.(uri)}
    />
  );
}

export const PdfPage = memo(function RenderedPage({
  session,
  id,
  index,
  uri,
  width,
  height,
  divider,
  scale,
  moving,
  detail,
  marks,
  ink,
  retry,
  selection,
  select,
  edit,
  notify,
  dragging,
}: Props) {
  const active = selection?.index === index ? selection.boxes : undefined;
  const gesture = usePdfSelection({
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
  });
  const [sharp, setSharp] = useState<string>();
  useEffect(() => {
    if (!detail) {
      setSharp(undefined);
      return;
    }
    if (moving || sharp || !catalog?.readPdfDetail) return;
    let live = true;
    catalog.readPdfDetail(id, index).then(
      image => {
        if (live) setSharp(image);
      },
      () => {}, // The base image remains readable if this optional render fails.
    );
    return () => {
      live = false;
    };
  }, [id, index, detail, moving, sharp]);

  function rect([x, y, right, bottom]: Box, underline = false) {
    return {
      left: x * width,
      top: underline ? bottom * height - 2 : y * height,
      width: (right - x) * width,
      height: underline ? 2 : (bottom - y) * height,
    };
  }
  function grip(end: boolean, boxes: Box[]) {
    const target = gesture.grip(end, boxes);
    return (
      <View
        testID={end ? 'selection-end' : 'selection-start'}
        style={[styles.handle, { left: target.left, top: target.top }]}
        onStartShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={target.start}
        onResponderMove={gesture.move}
        onResponderTerminate={gesture.cancel}
        onResponderRelease={gesture.release}
      >
        <View
          pointerEvents="none"
          style={[styles.pin, end ? styles.end : styles.start]}
        />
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
        onLongPress={gesture.hold}
        onTouchMove={gesture.move}
        onTouchEnd={gesture.release}
        onTouchCancel={gesture.cancel}
        style={StyleSheet.absoluteFill}
      >
        <PageImage uri={uri} size={{ width, height }} missing={retry} />
        {detail && sharp && <PageImage uri={sharp} />}
      </Pressable>
      {divider && (
        <View
          testID={'pdf-divider-' + index}
          pointerEvents="none"
          style={[styles.divider, { height: 1.5 / scale }]}
        />
      )}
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
                  ? { backgroundColor: m.color + '66' }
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
  divider: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: '#000000',
  },
  box: { position: 'absolute' },
  underline: { backgroundColor: '#3973BD' },
  selected: { backgroundColor: '#408BE95C' },
  handle: {
    position: 'absolute',
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  start: { borderTopRightRadius: 0 },
  end: { borderTopLeftRadius: 0 },
  pin: {
    width: 17,
    height: 17,
    borderRadius: 10,
    backgroundColor: '#3079CE',
    borderWidth: 1,
    borderColor: '#FFFFFF',
  },
});
