import { QuickPress } from '../components/QuickPress';
import { AppIcon, type IconName } from '../components/AppIcon';
import { useEffect, type ReactNode } from 'react';
import {
  Animated,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  useAnimatedValue,
  View,
} from 'react-native';
import type { Theme } from '../theme/themes';

type SheetProps = {
  title: string;
  theme: Theme;
  children: ReactNode;
  close: () => void;
  cancelLabel?: string;
  locked?: boolean;
  preview?: boolean;
  onInteraction?: () => void;
};

export function LibrarySheet({
  title,
  theme,
  children,
  close,
  cancelLabel = 'Cancel',
  locked = false,
  preview,
  onInteraction,
}: SheetProps) {
  const opacity = useAnimatedValue(1);
  useEffect(() => {
    if (preview === undefined) return;
    const animation = Animated.timing(opacity, {
      toValue: preview ? 0.35 : 1,
      duration: 160,
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [opacity, preview]);

  return (
    <Modal transparent animationType="fade" onRequestClose={close}>
      <Animated.View
        style={[styles.overlay, { opacity }]}
        needsOffscreenAlphaCompositing={preview !== undefined}
      >
        <QuickPress
          accessible={false}
          style={StyleSheet.absoluteFill}
          onPress={close}
        />
        <View
          style={[styles.sheet, { backgroundColor: theme.surface }]}
          onTouchStart={onInteraction}
        >
          <ScrollView
            keyboardShouldPersistTaps="handled"
            scrollEnabled={!locked}
          >
            <Text
              accessibilityRole="header"
              numberOfLines={3}
              style={[styles.title, { color: theme.text }]}
            >
              {title}
            </Text>
            {children}
          </ScrollView>
          <MenuRow theme={theme} label={cancelLabel} onPress={close} accent />
        </View>
      </Animated.View>
    </Modal>
  );
}

type RowProps = {
  icon?: IconName;
  label: string;
  theme: Theme;
  onPress: () => void;
  selected?: boolean;
  accent?: boolean;
  accessibilityLabel?: string;
  hint?: string;
  disabled?: boolean;
};
export function MenuRow({
  icon,
  label,
  theme,
  onPress,
  selected,
  accent,
  accessibilityLabel,
  hint,
  disabled,
}: RowProps) {
  return (
    <QuickPress
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected, disabled }}
      accessibilityHint={hint}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        (pressed || selected) && { backgroundColor: theme.background },
        disabled && styles.dim,
      ]}
    >
      {icon && <AppIcon name={icon} theme={theme} size={22} />}
      <Text
        style={[
          styles.label,
          { color: accent || selected ? theme.accent : theme.text },
        ]}
      >
        {label}
      </Text>
      {selected && <AppIcon name="check" theme={theme} size={20} />}
    </QuickPress>
  );
}
const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.5)',
    padding: 20,
  },
  sheet: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '90%',
    padding: 14,
    borderRadius: 20,
  },
  title: { fontSize: 20, fontWeight: 'bold', padding: 10 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    gap: 8,
  },
  label: { fontSize: 16, flex: 1, fontWeight: '500' },
  dim: { opacity: 0.55 },
});
