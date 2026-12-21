import { QuickPress } from './QuickPress';
import { StyleSheet, Text } from 'react-native';
import type { Theme } from '../theme/themes';

type ActionButtonProps = {
  theme: Theme;
  label: string;
  onPress: () => void;
  secondary?: boolean;
  disabled?: boolean;
};

export function ActionButton({
  theme,
  label,
  onPress,
  secondary,
  disabled,
}: ActionButtonProps) {
  return (
    <QuickPress
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: secondary ? theme.surface : theme.accent },
        (pressed || disabled) && styles.dimmed,
      ]}
    >
      <Text
        style={[
          styles.label,
          { color: secondary ? theme.text : theme.background },
        ]}
      >
        {label}
      </Text>
    </QuickPress>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 48,
    paddingHorizontal: 20,
    paddingVertical: 13,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { fontSize: 16, fontWeight: '600', textAlign: 'center' },
  dimmed: { opacity: 0.65 },
});
