import { createAsyncStorage } from '@react-native-async-storage/async-storage';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Animated,
  Image,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { CustomShelf } from '../documents/NativeBookCatalog';
import type { Theme } from '../theme/themes';
import { AppIcon } from '../components/AppIcon';
import { LibrarySheet, MenuRow } from './LibrarySheet';
import { sorts, type Sort } from './collections';
import { move } from './shelfOrder';

const textures = {
  Wood: require('../../assets/backgrounds/wood.png'),
  Linen: require('../../assets/backgrounds/linen.png'),
};
type Finish = 'Theme' | 'Wood' | 'Linen' | 'Custom';
export type Design = {
  columns: number;
  finish: Finish;
  color: string;
  sort: Sort | 'Manual';
  order: string[];
};
const storage = createAsyncStorage('shelf_designs');
type Settings = { shelves: string[]; designs: Record<string, Design> };
const empty: Settings = { shelves: [], designs: {} };
export const plain: Design = {
  columns: 0,
  finish: 'Theme',
  color: '#694731',
  sort: 'Title',
  order: [],
};

function validIds(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(id => typeof id === 'string');
}

function loadDesigns(raw: string): Settings {
  const data = JSON.parse(raw);
  if (!validIds(data?.shelves) || !data.designs) return empty;
  const designs: Record<string, Design> = {};
  for (const key of Object.keys(data.designs)) {
    const item = data.designs[key];
    if (
      /^\d+$/.test(key) &&
      [0, 1, 2, 3, 4, 5].includes(item?.columns) &&
      ['Theme', 'Wood', 'Linen', 'Custom'].includes(item.finish) &&
      /^#[0-9a-f]{6}$/i.test(item.color) &&
      [...sorts, 'Manual'].includes(item.sort) &&
      validIds(item.order)
    )
      designs[key] = item;
  }
  return { shelves: data.shelves, designs };
}

export function useShelfDesigns(notify: (msg: string) => void) {
  const [saved, setSaved] = useState(empty);
  useEffect(() => {
    let active = true;
    storage
      .getMany(['layout'])
      .then(values => {
        if (active && values.layout) setSaved(loadDesigns(values.layout));
      })
      .catch(() => {
        if (active) notify('Couldn’t load shelf preferences.');
      });
    return () => {
      active = false;
    };
  }, [notify]);
  function store(next: Settings) {
    setSaved(next);
    storage
      .setMany({ layout: JSON.stringify(next) })
      .catch(() => notify('Shelf view changed for this session only.'));
  }
  function update(id: number, design: Design) {
    store({ ...saved, designs: { ...saved.designs, [id]: design } });
  }
  // SQLite can reuse a deleted ID. A new shelf should never inherit a
  // deleted shelf's design. Restoring it with Undo keeps the original ID.
  function resetNewShelf(id: number) {
    if (!saved.designs[id] && !saved.shelves.includes(String(id))) return;
    const designs = { ...saved.designs };
    delete designs[id];
    store({
      designs,
      shelves: saved.shelves.filter(key => key !== String(id)),
    });
  }
  return {
    designs: saved.designs,
    order: saved.shelves,
    update,
    resetNewShelf,
    reorder: (shelves: string[]) => store({ ...saved, shelves }),
  };
}

export function ShelfSurface({
  design,
  children,
}: {
  design?: Design;
  children: ReactNode;
}) {
  if (!design || design.finish === 'Theme') return <>{children}</>;
  const style = [styles.surface, { backgroundColor: design.color }];
  if (design.finish === 'Custom') return <View style={style}>{children}</View>;
  return (
    <View style={style}>
      <Image
        accessible={false}
        pointerEvents="none"
        source={textures[design.finish]}
        resizeMode="repeat"
        style={styles.texture}
      />
      {children}
    </View>
  );
}

export function DesignSheet({
  theme,
  design,
  close,
  apply,
  arrange,
}: {
  theme: Theme;
  design: Design;
  close: () => void;
  apply: (next: Design) => void;
  arrange: () => void;
}) {
  const [draft, setDraft] = useState(design);
  const ink = { color: theme.text };
  const valid = /^#[0-9a-f]{6}$/i.test(draft.color);
  return (
    <LibrarySheet title="Shelf appearance" theme={theme} close={close}>
      <Text style={[styles.label, ink]}>Background</Text>
      <View style={styles.wrap}>
        {(['Theme', 'Wood', 'Linen', 'Custom'] as const).map(finish => (
          <Pressable
            key={finish}
            accessibilityRole="radio"
            accessibilityState={{ checked: draft.finish === finish }}
            accessibilityLabel={finish}
            style={[
              styles.chip,
              {
                backgroundColor:
                  draft.finish === finish ? theme.accent : theme.background,
              },
            ]}
            onPress={() => setDraft({ ...draft, finish })}
          >
            <Text
              style={{
                color: draft.finish === finish ? theme.background : theme.text,
              }}
            >
              {finish}
            </Text>
          </Pressable>
        ))}
      </View>
      {draft.finish === 'Custom' && (
        <TextInput
          accessibilityLabel="Shelf color"
          value={draft.color}
          maxLength={7}
          onChangeText={color => setDraft({ ...draft, color })}
          style={[styles.chip, ink, { backgroundColor: theme.background }]}
        />
      )}
      <Text style={[styles.label, ink]}>Covers per row</Text>
      <View style={styles.wrap}>
        {[0, 1, 2, 3, 4, 5].map(n => (
          <Pressable
            key={n}
            accessibilityRole="radio"
            accessibilityLabel={n ? n + ' per row' : 'Automatic columns'}
            accessibilityState={{ checked: draft.columns === n }}
            onPress={() => setDraft({ ...draft, columns: n })}
            style={[
              styles.chip,
              {
                backgroundColor:
                  draft.columns === n ? theme.accent : theme.background,
              },
            ]}
          >
            <Text
              style={{
                color: n === draft.columns ? theme.background : theme.text,
              }}
            >
              {n || 'Auto'}
            </Text>
          </Pressable>
        ))}
      </View>
      <Text style={[styles.label, ink]}>Sort by</Text>
      {([...sorts, 'Manual'] as const).map(sort => (
        <MenuRow
          theme={theme}
          key={sort}
          label={sort}
          selected={draft.sort === sort}
          onPress={() => setDraft({ ...draft, sort })}
        />
      ))}
      <MenuRow
        theme={theme}
        label="Arrange books"
        icon="sort"
        disabled={!valid}
        onPress={() => {
          apply(draft);
          arrange();
        }}
      />
      <MenuRow
        theme={theme}
        label="Reset shelf"
        onPress={() => setDraft(plain)}
      />
      <MenuRow
        theme={theme}
        label="Apply"
        disabled={!valid}
        accent
        onPress={() => apply(draft)}
      />
    </LibrarySheet>
  );
}

type Item = Pick<CustomShelf, 'id' | 'name'> | { id: string; name: string };

function Movable({
  item,
  index,
  length,
  theme,
  onMove,
  lock,
}: {
  item: Item;
  index: number;
  length: number;
  theme: Theme;
  onMove: (from: number, to: number) => void;
  lock: (v: boolean) => void;
}) {
  const translateY = useRef(new Animated.Value(0)).current;
  const [held, setHeld] = useState(false);
  function finish() {
    translateY.setValue(0);
    setHeld(false);
    lock(false);
  }
  const pan = PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onPanResponderGrant: () => {
      setHeld(true);
      lock(true);
    },
    onPanResponderTerminationRequest: () => false,
    onPanResponderMove: (_, g) =>
      translateY.setValue(
        Math.min((length - index - 1) * 56, Math.max(-index * 56, g.dy)),
      ),
    onPanResponderRelease: (_, g) => {
      finish();
      onMove(
        index,
        Math.min(length - 1, Math.max(0, index + Math.round(g.dy / 56))),
      );
    },
    onPanResponderTerminate: finish,
  });
  return (
    <Animated.View
      style={[
        styles.item,
        held && styles.raised,
        {
          backgroundColor: held ? theme.background : theme.surface,
          transform: [{ translateY }],
        },
      ]}
    >
      <View
        {...pan.panHandlers}
        style={styles.drag}
        accessible
        accessibilityLabel={'Move ' + item.name}
        accessibilityRole="adjustable"
        accessibilityValue={{ min: 1, max: length, now: index + 1 }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={e =>
          onMove(
            index,
            index + (e.nativeEvent.actionName === 'increment' ? 1 : -1),
          )
        }
      >
        <AppIcon name="menu" theme={theme} />
      </View>
      <Text numberOfLines={1} style={[styles.name, { color: theme.text }]}>
        {item.name}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={'Move ' + item.name + ' up'}
        disabled={!index}
        style={styles.drag}
        onPress={() => onMove(index, index - 1)}
      >
        <Text
          style={[
            { color: index ? theme.accent : theme.text },
            !index && styles.dim,
          ]}
        >
          Up
        </Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={'Move ' + item.name + ' down'}
        disabled={index === length - 1}
        style={styles.drag}
        onPress={() => onMove(index, index + 1)}
      >
        <Text
          style={[{ color: theme.accent }, index === length - 1 && styles.dim]}
        >
          Down
        </Text>
      </Pressable>
    </Animated.View>
  );
}

export function OrderSheet({
  theme,
  title,
  items,
  close,
  save,
}: {
  theme: Theme;
  title: string;
  items: Item[];
  close: () => void;
  save: (order: string[]) => void;
}) {
  const [draft, setDraft] = useState(items);
  const [locked, lock] = useState(false);
  return (
    <LibrarySheet theme={theme} title={title} locked={locked} close={close}>
      <MenuRow
        theme={theme}
        label="Save order"
        accent
        onPress={() => save(draft.map(item => String(item.id)))}
      />
      <Text style={[styles.label, { color: theme.text }]}>
        Drag a handle or use Up and Down.
      </Text>
      {draft.map((item, index) => (
        <Movable
          key={item.id}
          item={item}
          index={index}
          length={draft.length}
          theme={theme}
          lock={lock}
          onMove={(from, to) => setDraft(current => move(current, from, to))}
        />
      ))}
    </LibrarySheet>
  );
}
const styles = StyleSheet.create({
  raised: { zIndex: 1 },
  texture: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: '100%',
    height: '100%',
  },
  dim: { opacity: 0.4 },
  item: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 8,
  },
  drag: {
    minHeight: 48,
    minWidth: 48,
    justifyContent: 'center',
    alignItems: 'center',
  },
  name: { flex: 1, fontSize: 16 },
  chip: {
    borderRadius: 10,
    minWidth: 48,
    minHeight: 48,
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  label: { fontSize: 16, paddingVertical: 10 },
  surface: {
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
});
