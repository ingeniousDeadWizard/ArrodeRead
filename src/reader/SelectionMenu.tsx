import { useState } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { QuickPress } from '../components/QuickPress';
import { AppIcon } from '../components/AppIcon';
import type { Theme } from '../theme/themes';
import { shades } from './marks';
import type { Selection } from './passages';

type Props = {
  theme: Theme;
  selection: Selection;
  choose: (action: string, color?: string) => void;
  close: () => void;
};

export function SelectionMenu({ theme, selection, choose, close }: Props) {
  const [more, setMore] = useState(false);
  const [height, setHeight] = useState(104);
  const { height: screen } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const above = selection.anchor - height - 14;
  const top = Math.max(
    insets.top + 6,
    Math.min(
      screen - height - insets.bottom - 8,
      above >= insets.top + 6 ? above : selection.anchor + 66,
    ),
  );
  const actions = more
    ? ['Add note', 'Underline', 'Share', 'Web search']
    : ['Copy', 'Highlight', 'Translate', 'Dictionary'];
  return (
    <View
      style={[styles.menu, { top, backgroundColor: theme.surface }]}
      onLayout={e => setHeight(e.nativeEvent.layout.height)}
    >
      <View style={styles.row}>
        {actions.map(action => (
          <QuickPress
            key={action}
            accessibilityRole="button"
            accessibilityLabel={action}
            style={({ pressed }) => [
              styles.action,
              pressed && { backgroundColor: theme.background },
            ]}
            onPress={() => choose(action)}
          >
            <Text
              style={[
                styles.label,
                { color: action === 'Highlight' ? theme.accent : theme.text },
              ]}
            >
              {action}
            </Text>
          </QuickPress>
        ))}
        <QuickPress
          style={styles.icon}
          accessibilityRole="button"
          accessibilityLabel={more ? 'Selection actions' : 'More actions'}
          onPress={() => setMore(!more)}
        >
          <AppIcon size={22} name={more ? 'back' : 'more'} theme={theme} />
        </QuickPress>
      </View>
      <View
        style={[styles.row, styles.colors, { borderColor: theme.background }]}
      >
        {shades.map(([name, color]) => (
          <QuickPress
            key={name}
            style={styles.icon}
            accessibilityRole="button"
            accessibilityLabel={'Highlight in ' + name}
            onPress={() => choose('Highlight', color)}
          >
            <View style={[styles.swatch, { backgroundColor: color }]} />
          </QuickPress>
        ))}
        <QuickPress
          style={styles.icon}
          accessibilityRole="button"
          accessibilityLabel="Dismiss selection"
          onPress={close}
        >
          <AppIcon name="close" size={18} theme={theme} />
        </QuickPress>
      </View>
    </View>
  );
}
const styles = StyleSheet.create({
  menu: {
    position: 'absolute',
    alignSelf: 'center',
    width: '96%',
    maxWidth: 400,
    borderRadius: 16,
    paddingHorizontal: 5,
    elevation: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-evenly',
    flexWrap: 'wrap',
  },
  action: {
    minHeight: 48,
    minWidth: 44,
    paddingHorizontal: 4,
    justifyContent: 'center',
    borderRadius: 10,
  },
  label: { fontSize: 13, fontWeight: '600' },
  icon: {
    width: 44,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  colors: { borderTopWidth: 1 },
  swatch: { width: 26, height: 26, borderRadius: 13 },
});
