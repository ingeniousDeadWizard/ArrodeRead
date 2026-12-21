import { QuickPress } from './QuickPress';
import { useEffect, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  StyleSheet,
  Text,
  useAnimatedValue,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Theme } from '../theme/themes';
import type { UndoAction } from './useNotice';

type Props = {
  theme: Theme;
  action?: UndoAction;
};

const width = 64;
const height = 68;
const notch = 13;

export function UndoBookmark({ theme, action }: Props) {
  const insets = useSafeAreaInsets();
  const progress = useAnimatedValue(0);
  // The ribbon stays mounted during retraction, but stops accepting taps immediately.
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!visible) {
      if (action) setVisible(true);
      return;
    }

    let active = true;
    async function roll() {
      const reduced = await AccessibilityInfo.isReduceMotionEnabled();
      if (!active) return;
      if (action) progress.setValue(0);
      Animated.timing(progress, {
        toValue: action ? 1 : 0,
        duration: reduced ? 0 : action ? 360 : 240,
        easing: action ? Easing.out(Easing.cubic) : Easing.inOut(Easing.quad),
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (active && finished && !action) setVisible(false);
      });
    }
    roll();
    return () => {
      active = false;
      progress.stopAnimation();
    };
  }, [action, progress, visible]);

  if (!visible) return null;

  // Move the clipping edge and counter-move the fabric to pin its top in place.
  const edge = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [-height, 0],
  });
  const curl = progress.interpolate({
    inputRange: [0, 0.2, 0.78, 1],
    outputRange: [0, 1, 0.8, 0],
  });
  const accent = { backgroundColor: theme.accent };

  return (
    <QuickPress
      disabled={!action}
      pointerEvents={action ? 'auto' : 'none'}
      accessible={!!action}
      accessibilityRole="button"
      accessibilityLabel={action ? 'Undo' : undefined}
      accessibilityHint={action?.hint}
      onPress={action?.perform}
      style={({ pressed }) => [
        styles.corner,
        { top: insets.top, right: insets.right + 16 },
        pressed && styles.pressed,
      ]}
    >
      <Animated.View
        style={[styles.mask, { transform: [{ translateY: edge }] }]}
      >
        <Animated.View
          style={{ transform: [{ translateY: Animated.multiply(edge, -1) }] }}
        >
          <View style={[styles.ribbon, accent]}>
            {action && (
              <Text
                adjustsFontSizeToFit
                numberOfLines={1}
                style={[styles.label, { color: theme.background }]}
              >
                Undo
              </Text>
            )}
          </View>
          <View style={styles.tails}>
            <View
              style={[
                styles.tail,
                { borderLeftWidth: width / 2, borderLeftColor: theme.accent },
              ]}
            />
            <View
              style={[
                styles.tail,
                { borderRightWidth: width / 2, borderRightColor: theme.accent },
              ]}
            />
          </View>
        </Animated.View>
        <Animated.View
          style={[
            styles.roll,
            accent,
            { opacity: curl, transform: [{ scaleY: curl }] },
          ]}
        >
          <View style={styles.highlight} />
          <View style={styles.shade} />
        </Animated.View>
      </Animated.View>
    </QuickPress>
  );
}

const styles = StyleSheet.create({
  corner: {
    position: 'absolute',
    width,
    height,
    overflow: 'hidden',
    zIndex: 2,
  },
  pressed: { opacity: 0.8 },
  mask: { width, height, overflow: 'hidden' },
  ribbon: {
    height: height - notch,
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  label: { fontSize: 16, textAlign: 'center', fontWeight: 'bold' },
  tails: { flexDirection: 'row' },
  tail: { borderBottomWidth: notch, borderBottomColor: 'transparent' },
  roll: {
    position: 'absolute',
    bottom: 0,
    width,
    height: 12,
    borderRadius: 4,
    overflow: 'hidden',
    borderTopWidth: 1,
    borderTopColor: 'rgba(0,0,0,0.18)',
    borderBottomWidth: 2,
    borderBottomColor: 'rgba(0,0,0,0.32)',
    justifyContent: 'space-between',
  },
  highlight: { height: 4, backgroundColor: 'rgba(255,255,255,0.32)' },
  shade: { height: 3, backgroundColor: 'rgba(0,0,0,0.16)' },
});
