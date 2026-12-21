import { QuickPress } from '../components/QuickPress';
import { memo, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Image,
  PanResponder,
  StyleSheet,
  Text,
  useAnimatedValue,
  View,
} from 'react-native';
import { displayPercent } from '../reader/location';
import type { Theme } from '../theme/themes';
import type { CatalogBook } from './NativeBookCatalog';

type Props = {
  book: CatalogBook;
  busy: boolean;
  open: (book: CatalogBook) => void;
  details?: (book: CatalogBook) => void;
  theme: Theme;
  onMembershipChange: (book: CatalogBook, selected: boolean) => void;
};

// This threshold controls the action on release. The row always follows the finger.
const commitDistance = 56;
const hints = {
  add: { right: true, label: 'Add' },
  remove: { right: false, label: 'Remove' },
  alreadyAdded: { right: true, label: 'In Library' },
  alreadyRemoved: { right: false, label: 'Not added' },
};

function isHorizontal(dx: number, dy: number) {
  return Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy) * 1.5;
}

export const DocumentRow = memo(function DocumentRowContent({
  book,
  busy,
  open,
  details,
  theme,
  onMembershipChange,
}: Props) {
  const offset = useAnimatedValue(0);
  const disabled = busy || (!book.available && !book.inLibrary);
  const [hint, setHint] = useState<(typeof hints)[keyof typeof hints]>();
  const [ready, setReady] = useState(false);
  // A thumbnail or a pending save can change the row during a gesture.
  const latest = useRef({ book, disabled, onMembershipChange });
  useLayoutEffect(() => {
    latest.current = { book, disabled, onMembershipChange };
  });

  const responder = useMemo(() => {
    // PanResponder resets dx and dy on grant. Keep the movement that
    // established the swipe so the row follows the finger from the start.
    let initialX = 0;
    let initialY = 0;

    function move(dx: number, dy: number) {
      const right = dx > 0;
      const blocked = right === latest.current.book.inLibrary;
      const distance = Math.abs(dx);
      if (blocked) setHint(right ? hints.alreadyAdded : hints.alreadyRemoved);
      else setHint(right ? hints.add : hints.remove);
      setReady(!blocked && distance >= commitDistance && isHorizontal(dx, dy));
      offset.setValue(dx);
    }

    function reset() {
      Animated.spring(offset, {
        toValue: 0,
        stiffness: 320,
        damping: 32,
        mass: 0.8,
        overshootClamping: true,
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished) setHint(undefined);
      });
    }

    return PanResponder.create({
      // The entire row accepts swipes, including the text action.
      onMoveShouldSetPanResponderCapture: (
        _,
        { dx, dy, numberActiveTouches },
      ) => {
        if (
          latest.current.disabled ||
          numberActiveTouches !== 1 ||
          !isHorizontal(dx, dy)
        ) {
          return false;
        }
        initialX = dx;
        initialY = dy;
        return true;
      },
      onPanResponderGrant: () => move(initialX, initialY),
      onPanResponderMove: (_, { dx, dy }) => move(initialX + dx, initialY + dy),
      onPanResponderTerminate: reset,
      onPanResponderRelease: (_, gesture) => {
        reset();
        const dx = initialX + gesture.dx;
        const dy = initialY + gesture.dy;
        const current = latest.current;
        if (
          !current.disabled &&
          Math.abs(dx) >= commitDistance &&
          isHorizontal(dx, dy)
        ) {
          current.onMembershipChange(current.book, dx > 0);
        }
      },
    });
  }, [offset]);

  const tint = useMemo(
    () =>
      offset.interpolate({
        inputRange: [-commitDistance, -10, 0, 10, commitDistance],
        outputRange: [0.13, 0.05, 0, 0.05, 0.13],
        extrapolate: 'clamp',
      }),
    [offset],
  );
  const tapOpacity = useMemo(
    () =>
      offset.interpolate({
        inputRange: [-commitDistance, 0, commitDistance],
        outputRange: [0, 1, 0],
        extrapolate: 'clamp',
      }),
    [offset],
  );
  // Once the label fits, move it half as far as the row to keep it centered.
  const labelOffset = useMemo(
    () =>
      offset.interpolate({
        inputRange: [
          -2 * commitDistance,
          -commitDistance,
          commitDistance,
          2 * commitDistance,
        ],
        outputRange: [-commitDistance / 2, 0, 0, commitDistance / 2],
        extrapolate: 'extend',
      }),
    [offset],
  );
  const text = { color: theme.text };
  const surface = { backgroundColor: theme.surface };
  return (
    <View style={[styles.clip, surface]} {...responder.panHandlers}>
      {hint && (
        <Animated.View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[
            styles.hint,
            hint.right ? styles.left : styles.right,
            { transform: [{ translateX: labelOffset }] },
          ]}
        >
          <Text
            numberOfLines={2}
            adjustsFontSizeToFit
            style={[
              styles.hintLabel,
              { color: ready ? theme.accent : theme.text },
              !ready && styles.muted,
            ]}
          >
            {hint.label}
          </Text>
        </Animated.View>
      )}
      <Animated.View
        style={[
          styles.document,
          {
            backgroundColor: theme.background,
            transform: [{ translateX: offset }],
          },
        ]}
      >
        <Animated.View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: theme.accent, opacity: tint },
          ]}
        />
        <QuickPress
          accessibilityRole="button"
          accessibilityLabel={`Open ${book.title}`}
          accessibilityHint={
            details ? 'Hold for document details and actions' : undefined
          }
          accessibilityValue={
            book.openedAt
              ? { text: displayPercent(book.progress ?? 0) + '% read' }
              : undefined
          }
          onPress={() => open(book)}
          onLongPress={details ? () => details(book) : undefined}
          style={({ pressed }) => [styles.open, pressed && styles.muted]}
        >
          <View style={[styles.thumbnail, surface]}>
            {book.coverUri ? (
              <Image
                source={{ uri: book.coverUri }}
                resizeMode="contain"
                style={styles.thumbnail}
                accessible={false}
              />
            ) : (
              <Text style={[styles.format, text]}>
                {book.format.replace('.', '\n')}
              </Text>
            )}
            {!!book.openedAt && (
              <View
                style={[styles.track, { backgroundColor: theme.surface }]}
                pointerEvents="none"
              >
                <View
                  style={[
                    styles.progress,
                    {
                      backgroundColor: theme.accent,
                      width: `${displayPercent(book.progress ?? 0)}%`,
                    },
                  ]}
                />
              </View>
            )}
          </View>
          <View style={styles.details}>
            <Text style={[styles.label, styles.title, text]} numberOfLines={2}>
              {book.title}
            </Text>
            {(!book.available || book.author || book.coverUri) && (
              <Text style={[styles.caption, text]} numberOfLines={1}>
                {!book.available
                  ? 'Access unavailable'
                  : book.author || book.format}
              </Text>
            )}
          </View>
        </QuickPress>
        <QuickPress
          accessibilityRole="button"
          accessibilityLabel={
            book.inLibrary
              ? `Remove ${book.title} from Library`
              : `Add ${book.title} to Library`
          }
          accessibilityState={{ selected: book.inLibrary }}
          disabled={disabled}
          onPress={() => onMembershipChange(book, !book.inLibrary)}
          style={({ pressed }) => [styles.membership, pressed && styles.muted]}
        >
          <Animated.View style={{ opacity: tapOpacity }}>
            {/* Reserve the longer label's space in both states. */}
            <Text
              style={[
                styles.label,
                styles.center,
                { color: theme.accent },
                !book.inLibrary && styles.hidden,
              ]}
            >
              Remove from Library
            </Text>
            {!book.inLibrary && (
              <View style={styles.add}>
                <Text
                  style={[styles.label, styles.center, { color: theme.accent }]}
                >
                  Add to Library
                </Text>
              </View>
            )}
          </Animated.View>
        </QuickPress>
      </Animated.View>
    </View>
  );
});

const styles = StyleSheet.create({
  clip: { overflow: 'hidden', justifyContent: 'center' },
  hint: {
    position: 'absolute',
    width: commitDistance,
    alignItems: 'center',
    justifyContent: 'center',
  },
  left: { left: 0 },
  right: { right: 0 },
  muted: { opacity: 0.65 },
  hintLabel: { fontSize: 13, fontWeight: '600', textAlign: 'center' },
  document: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
  },
  open: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 56,
  },
  track: {
    position: 'absolute',
    height: 3,
    left: 0,
    right: 0,
    bottom: -5,
    borderRadius: 2,
    overflow: 'hidden',
  },
  progress: { height: 3 },
  thumbnail: {
    width: 36,
    height: 52,
    borderRadius: 3,
    justifyContent: 'center',
  },
  format: { fontSize: 10, textAlign: 'center', fontWeight: '600' },
  details: { flex: 1, gap: 4 },
  title: { lineHeight: 18 },
  caption: { fontSize: 14, lineHeight: 16 },
  membership: {
    width: '38%',
    minWidth: 116,
    minHeight: 56,
    padding: 8,
    justifyContent: 'center',
  },
  label: { fontWeight: '600', fontSize: 16 },
  center: { textAlign: 'center' },
  hidden: { opacity: 0 },
  add: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
