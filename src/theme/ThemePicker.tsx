import { Pressable, StyleSheet, Text, View } from 'react-native';
import { themes, type Theme } from './themes';

type ThemePickerProps = {
  theme: Theme;
  onSelect: (option: Theme) => void;
  disabled?: boolean;
};

export function ThemePicker({ theme, onSelect, disabled }: ThemePickerProps) {
  return (
    <>
      <Text style={[styles.caption, { color: theme.text }]}>
        Choose a theme
      </Text>
      <View style={styles.options} accessibilityRole="radiogroup">
        {themes.map(option => {
          const selected = option.id === theme.id;
          return (
            <Pressable
              key={option.id}
              accessibilityRole="radio"
              accessibilityLabel={option.name}
              accessibilityState={{ checked: selected, disabled }}
              disabled={disabled}
              onPress={() => onSelect(option)}
              style={styles.option}
            >
              <View
                style={[
                  styles.frame,
                  selected && { borderColor: theme.accent },
                ]}
              >
                <View
                  style={[styles.cover, { backgroundColor: option.surface }]}
                >
                  <View
                    style={[styles.ribbon, { backgroundColor: option.accent }]}
                  />
                  <Text
                    allowFontScaling={false}
                    style={[styles.sample, { color: option.text }]}
                  >
                    Aa
                  </Text>
                </View>
              </View>
              <Text style={{ color: selected ? theme.accent : theme.text }}>
                {option.name}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  caption: {
    fontSize: 16,
    marginBottom: 16,
  },
  options: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    maxWidth: 288,
    gap: 12,
  },
  option: {
    minWidth: 84,
    alignItems: 'center',
    gap: 8,
  },
  frame: {
    borderWidth: 2,
    borderColor: 'transparent',
    borderRadius: 10,
    padding: 3,
  },
  cover: {
    width: 56,
    height: 78,
    borderRadius: 5,
    justifyContent: 'center',
    alignItems: 'center',
  },
  ribbon: {
    position: 'absolute',
    top: 0,
    right: 9,
    width: 7,
    height: 16,
  },
  sample: {
    fontFamily: 'serif',
    fontSize: 24,
  },
});
