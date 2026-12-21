import { type ReactNode, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  BackHandler,
  Easing,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ActionButton } from './ActionButton';
import type { Theme } from '../theme/themes';

type Navigation = {
  theme: Theme;
  onSettings: () => void;
} & (
  | { current: 'library'; onDocuments: () => void }
  | { current: 'documents'; onLibrary: () => void }
);

type SidebarProps = Navigation & {
  message?: string;
  children: (menuButton: ReactNode) => ReactNode;
};

export function SidebarLayout({
  children,
  message,
  ...navigation
}: SidebarProps) {
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const onBack =
    navigation.current === 'documents' ? navigation.onLibrary : undefined;
  useEffect(() => {
    if (open || !onBack) return;
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        onBack();
        return true;
      },
    );
    return () => subscription.remove();
  }, [open, onBack]);

  const menuButton = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Open menu"
      accessibilityState={{ expanded: open }}
      onPress={() => {
        Keyboard.dismiss();
        setOpen(true);
      }}
      style={styles.menu}
    >
      <Text style={[styles.icon, { color: navigation.theme.text }]}>☰</Text>
    </Pressable>
  );

  return (
    <View style={styles.screen}>
      <View
        style={styles.screen}
        pointerEvents={open ? 'none' : 'auto'}
        importantForAccessibility={open ? 'no-hide-descendants' : 'auto'}
      >
        {children(menuButton)}
        {message && !open && (
          <View
            pointerEvents="none"
            style={[
              styles.notice,
              {
                bottom: insets.bottom + 16,
                backgroundColor: navigation.theme.surface,
              },
            ]}
          >
            <Text
              accessibilityLiveRegion="polite"
              style={[styles.message, { color: navigation.theme.text }]}
            >
              {message}
            </Text>
          </View>
        )}
      </View>
      {open && <Sidebar {...navigation} onClose={() => setOpen(false)} />}
    </View>
  );
}

function Sidebar(props: Navigation & { onClose: () => void }) {
  const { theme, onClose, onSettings } = props;
  const progress = useRef(new Animated.Value(0)).current;
  const reduceMotion = useRef(false);
  const width = Math.min(useWindowDimensions().width * 0.8, 340);
  const insets = useSafeAreaInsets();

  useEffect(() => {
    let active = true;
    async function open() {
      const reduced = await AccessibilityInfo.isReduceMotionEnabled();
      if (!active) return;
      reduceMotion.current = reduced;
      Animated.timing(progress, {
        toValue: 1,
        duration: reduced ? 0 : 240,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
    }
    open();
    return () => {
      active = false;
      progress.stopAnimation();
    };
  }, [progress]);

  function close() {
    Animated.timing(progress, {
      toValue: 0,
      duration: reduceMotion.current ? 0 : 180,
      easing: Easing.in(Easing.quad),
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) onClose();
    });
  }

  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      close();
      return true;
    });
    return () => back.remove();
  });

  // Use the screen's existing insets. A second Android window can report
  // different insets during its first frame, moving the buttons mid-slide.
  return (
    <View style={styles.overlay} accessibilityViewIsModal>
      <Animated.View
        pointerEvents="none"
        style={[styles.backdrop, { opacity: progress }]}
      />
      <Animated.View
        style={{
          width,
          backgroundColor: theme.background,
          transform: [
            {
              translateX: progress.interpolate({
                inputRange: [0, 1],
                outputRange: [-width, 0],
              }),
            },
          ],
        }}
      >
        <ScrollView
          contentContainerStyle={[
            styles.drawer,
            {
              paddingTop: 20 + insets.top,
              paddingBottom: 20 + insets.bottom,
              paddingLeft: 20 + insets.left,
            },
          ]}
        >
          <Text style={[styles.title, { color: theme.text }]}>ArrodeRead</Text>
          <ActionButton
            theme={theme}
            label="Library"
            onPress={props.current === 'library' ? close : props.onLibrary}
            secondary={props.current !== 'library'}
          />
          <ActionButton
            theme={theme}
            label="All Documents"
            onPress={props.current === 'documents' ? close : props.onDocuments}
            secondary={props.current !== 'documents'}
          />
          <ActionButton
            theme={theme}
            label="Settings"
            onPress={onSettings}
            secondary
          />
        </ScrollView>
      </Animated.View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Close menu"
        onPress={close}
        style={styles.dismiss}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  notice: {
    position: 'absolute',
    alignSelf: 'center',
    maxWidth: '90%',
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 12,
    elevation: 4,
  },
  message: { fontSize: 16, lineHeight: 22, textAlign: 'center' },
  menu: { minWidth: 48, minHeight: 48, justifyContent: 'center' },
  icon: { fontSize: 26 },
  title: { fontSize: 24, fontWeight: 'bold', marginVertical: 18 },
  overlay: { ...StyleSheet.absoluteFill, flexDirection: 'row' },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.55)' },
  drawer: { gap: 14, paddingRight: 20 },
  dismiss: { flex: 1 },
});
