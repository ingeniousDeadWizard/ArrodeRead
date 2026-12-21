import { useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { QuickPress } from '../components/QuickPress';
import { AppIcon } from '../components/AppIcon';
import type { Theme } from '../theme/themes';
import { ColorWheel, HighlightPicker } from './HighlightPicker';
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
  const [custom, setCustom] = useState(false);
  const [color, setColor] = useState<string>(shades[0][1]);
  const [held, setHeld] = useState(false);
  const [height, setHeight] = useState(104);
  const { height: screen } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const available = screen - insets.top - insets.bottom - 16;
  const above = selection.anchor - height - 14;
  const below = (selection.bottom ?? selection.anchor + 38) + 30;
  const top = Math.max(
    insets.top + 6,
    Math.min(
      screen - height - insets.bottom - 8,
      above >= insets.top + 6 ? above : below,
    ),
  );
  if (custom) {
    return (
      <View
        style={[
          styles.menu,
          { top, backgroundColor: theme.surface, maxHeight: available },
        ]}
        onLayout={e => setHeight(e.nativeEvent.layout.height)}
      >
        <ScrollView scrollEnabled={!held}>
          <HighlightPicker
            theme={theme}
            initial={color}
            text={selection.text}
            lock={setHeld}
            change={setColor}
          />
        </ScrollView>
        <View style={styles.row}>
          <QuickPress
            accessibilityRole="button"
            accessibilityLabel="Back to highlight colors"
            style={styles.action}
            onPress={() => setCustom(false)}
          >
            <Text style={{ color: theme.text }}>Back</Text>
          </QuickPress>
          <QuickPress
            accessibilityRole="button"
            accessibilityLabel="Use highlight color"
            style={styles.action}
            onPress={() => choose('Highlight', color)}
          >
            <Text style={{ color: theme.accent }}>Use color</Text>
          </QuickPress>
        </View>
      </View>
    );
  }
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
        {shades.map(([name, tint]) => (
          <QuickPress
            key={name}
            style={styles.icon}
            accessibilityRole="button"
            accessibilityLabel={'Highlight in ' + name}
            onPress={() => choose('Highlight', tint)}
          >
            <View style={[styles.swatch, { backgroundColor: tint }]} />
          </QuickPress>
        ))}
        <QuickPress
          style={styles.icon}
          accessibilityRole="button"
          accessibilityLabel="Custom highlight color"
          onPress={() => setCustom(true)}
        >
          <ColorWheel />
        </QuickPress>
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
