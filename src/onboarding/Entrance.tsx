import { useEffect, type ReactNode } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  StyleSheet,
  useAnimatedValue,
} from 'react-native';

export function Entrance({
  children,
  logo = false,
}: {
  children: ReactNode;
  logo?: boolean;
}) {
  const progress = useAnimatedValue(0);
  useEffect(() => {
    let active = true;
    async function enter() {
      const reduced = await AccessibilityInfo.isReduceMotionEnabled().catch(
        () => true,
      );
      if (!active) return;
      if (reduced) {
        progress.setValue(1);
        return;
      }
      Animated.timing(progress, {
        toValue: 1,
        duration: logo ? 380 : 220,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
    }
    enter();
    return () => {
      active = false;
      progress.stopAnimation();
    };
  }, [progress, logo]);

  const transform = logo
    ? [
        {
          scale: progress.interpolate({
            inputRange: [0, 1],
            outputRange: [0.92, 1],
          }),
        },
      ]
    : [
        {
          translateY: progress.interpolate({
            inputRange: [0, 1],
            outputRange: [10, 0],
          }),
        },
      ];
  return (
    <Animated.View
      style={[!logo && styles.page, { opacity: progress, transform }]}
    >
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({ page: { flexGrow: 1 } });
