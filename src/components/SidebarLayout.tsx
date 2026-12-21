import { QuickPress } from './QuickPress';
import { AppIcon } from './AppIcon';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  BackHandler,
  Easing,
  type GestureResponderEvent,
  Keyboard,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { collectionNames, type Collection } from '../library/collections';
import catalog from '../documents/NativeBookCatalog';
import { UndoBookmark } from './UndoBookmark';
import type { Notice } from './useNotice';
import type { Theme } from '../theme/themes';

type Navigation = {
  collection?: Collection;
  onCollection?: (collection: Collection) => void;
  onLibraryBack?: () => boolean;
  theme: Theme;
  onSettings: () => void;
} & (
  | { current: 'library'; onDocuments: () => void }
  | { current: 'documents'; onLibrary: () => void }
);

type SidebarProps = Navigation & {
  inactive?: boolean;
  notice?: Notice;
  children: (menuButton: ReactNode) => ReactNode;
};

function backgroundTaps(notice: Notice) {
  let start: { x: number; y: number } | undefined;

  function cancel() {
    start = undefined;
  }

  function checkMovement({ nativeEvent }: GestureResponderEvent) {
    if (!start) return;
    const { pageX, pageY, touches } = nativeEvent;
    if (
      touches.length > 1 ||
      Math.hypot(pageX - start.x, pageY - start.y) > 8
    ) {
      cancel();
    }
  }

  return {
    // Buttons and inputs get first choice. Observe unclaimed touches without
    // taking the responder away from scrolling, swiping or pull-to-refresh.
    onStartShouldSetResponder({ nativeEvent }: GestureResponderEvent) {
      const { pageX, pageY, touches } = nativeEvent;
      start = touches.length === 1 ? { x: pageX, y: pageY } : undefined;
      return false;
    },
    onTouchMove: checkMovement,
    onTouchCancel: cancel,
    onTouchEnd(event: GestureResponderEvent) {
      checkMovement(event);
      if (start && event.nativeEvent.touches.length === 0) notice.dismiss();
      cancel();
    },
  };
}

export function SidebarLayout({
  children,
  inactive,
  notice,
  ...navigation
}: SidebarProps) {
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const taps = useMemo(() => notice && backgroundTaps(notice), [notice]);
  useEffect(() => {
    const onBack =
      navigation.current === 'documents'
        ? () => {
            navigation.onLibrary();
            return true;
          }
        : navigation.onLibraryBack;
    if (inactive || open || !onBack) return;
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      onBack,
    );
    return () => subscription.remove();
  }, [open, navigation, inactive]);

  const menuButton = (
    <QuickPress
      accessibilityRole="button"
      accessibilityLabel="Open menu"
      accessibilityState={{ expanded: open }}
      onPress={() => {
        Keyboard.dismiss();
        setOpen(true);
      }}
      style={styles.menu}
    >
      <AppIcon name="menu" theme={navigation.theme} size={28} />
    </QuickPress>
  );

  return (
    <View style={styles.screen}>
      <View
        {...taps}
        style={styles.screen}
        pointerEvents={open ? 'none' : 'auto'}
        importantForAccessibility={open ? 'no-hide-descendants' : 'auto'}
      >
        {children(menuButton)}
        <UndoBookmark action={notice?.undo} theme={navigation.theme} />
        {notice && !open && (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.notice,
              {
                bottom: insets.bottom + 16,
                backgroundColor: navigation.theme.surface,
                opacity: notice.opacity,
              },
            ]}
          >
            <Text
              accessibilityLiveRegion="polite"
              style={[styles.message, { color: navigation.theme.text }]}
            >
              {notice.message}
            </Text>
          </Animated.View>
        )}
      </View>
      {open && <Sidebar {...navigation} onClose={() => setOpen(false)} />}
    </View>
  );
}

type NavKey = Collection | 'documents' | 'settings';
function Sidebar(props: Navigation & { onClose: () => void }) {
  const { theme, onClose, onSettings } = props;
  const groups: NavKey[][] = [['library', 'documents']];
  if (props.onCollection && catalog?.updateBooks) {
    groups.push(
      ['reading', 'favorites', 'later', 'finished'],
      ['shelves', 'create'],
      ['quotes', 'statistics', 'settings'],
    );
  } else {
    groups.push(['settings']);
  }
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
          <View style={styles.brand}>
            <Image
              source={require('../../assets/logos/ArrodeReadMark.png')}
              accessible={false}
              resizeMode="contain"
              style={[styles.logo, { tintColor: theme.accent }]}
            />
            <Text style={[styles.title, { color: theme.text }]}>
              ArrodeRead
            </Text>
          </View>
          {groups.map(group => (
            <View
              key={group[0]}
              style={[styles.group, { borderColor: theme.surface }]}
            >
              {group.map(key => {
                const label =
                  key === 'documents'
                    ? 'All Documents'
                    : key === 'settings'
                    ? 'Settings'
                    : collectionNames[key];
                const active =
                  key ===
                  (props.current === 'documents'
                    ? 'documents'
                    : props.collection ?? 'library');
                return (
                  <QuickPress
                    key={key}
                    accessibilityRole="button"
                    accessibilityLabel={label}
                    accessibilityState={{ selected: active }}
                    onPress={() => {
                      if (active) {
                        close();
                        return;
                      }
                      onClose();
                      if (key === 'settings') onSettings();
                      else if (key === 'documents') {
                        if (props.current === 'library') props.onDocuments();
                      } else if (
                        key === 'library' &&
                        props.current === 'documents'
                      )
                        props.onLibrary();
                      else props.onCollection?.(key);
                    }}
                    style={({ pressed }) => [
                      styles.navItem,
                      (active || pressed) && { backgroundColor: theme.surface },
                    ]}
                  >
                    <AppIcon name={key} theme={theme} size={26} />
                    <Text
                      style={[
                        styles.navLabel,
                        { color: active ? theme.accent : theme.text },
                      ]}
                    >
                      {label}
                    </Text>
                  </QuickPress>
                );
              })}
            </View>
          ))}
        </ScrollView>
      </Animated.View>
      <QuickPress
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
  logo: { width: 54, height: 36 },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
  },
  title: { flexShrink: 1, fontSize: 23, fontWeight: 'bold' },
  group: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 8 },
  navItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 48,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  navLabel: { flex: 1, fontSize: 16, fontWeight: '500' },
  overlay: { ...StyleSheet.absoluteFill, flexDirection: 'row' },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.55)' },
  drawer: { gap: 14, paddingRight: 20 },
  dismiss: { flex: 1 },
});
