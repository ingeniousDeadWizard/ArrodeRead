import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { QuickPress } from '../components/QuickPress';
import { LibrarySheet, MenuRow } from '../library/LibrarySheet';
import type { Theme } from '../theme/themes';
import {
  defaults,
  documentSorts,
  memberships,
  readingFilters,
  type DocumentFilters,
} from './documentFilters';

type Props = {
  theme: Theme;
  supported: readonly string[];
  folders: (string | null)[];
  current: DocumentFilters;
  apply: (next: DocumentFilters) => void;
  close: () => void;
};
export function DocumentFiltersSheet({
  theme,
  supported,
  folders,
  current,
  apply,
  close,
}: Props) {
  const [draft, setDraft] = useState(current);
  const [choosingFolder, setChoosingFolder] = useState(false);
  function choices<K extends Exclude<keyof DocumentFilters, 'folder'>>(
    label: string,
    key: K,
    options: readonly DocumentFilters[K][],
  ) {
    return (
      <View style={styles.group}>
        <Text style={[styles.heading, { color: theme.text }]}>{label}</Text>
        <View style={styles.row}>
          {options.map(value => {
            const active = draft[key] === value;
            return (
              <QuickPress
                key={value}
                accessibilityRole="button"
                accessibilityLabel={label + ' · ' + value}
                accessibilityState={{ selected: active }}
                style={({ pressed }) => [
                  styles.chip,
                  { backgroundColor: active ? theme.accent : theme.background },
                  pressed && styles.pressed,
                ]}
                onPress={() => setDraft({ ...draft, [key]: value })}
              >
                <Text style={{ color: active ? theme.background : theme.text }}>
                  {value}
                </Text>
              </QuickPress>
            );
          })}
        </View>
      </View>
    );
  }
  const folderName = (folder?: string | null) =>
    folder === undefined ? 'All folders' : folder ?? 'Unknown folder';
  if (choosingFolder)
    return (
      <LibrarySheet
        theme={theme}
        title="Folder"
        cancelLabel="Back"
        close={() => setChoosingFolder(false)}
      >
        {[undefined, ...folders].map(folder => (
          <MenuRow
            key={JSON.stringify([typeof folder, folder])}
            label={folderName(folder)}
            theme={theme}
            selected={draft.folder === folder}
            onPress={() => {
              setDraft({ ...draft, folder });
              setChoosingFolder(false);
            }}
          />
        ))}
      </LibrarySheet>
    );
  return (
    <LibrarySheet theme={theme} title="Sort and filter" close={close}>
      {choices('Sort by', 'sort', documentSorts)}
      {choices('Format', 'format', ['All', ...supported])}
      {choices('Library', 'membership', memberships)}
      {choices('Reading status', 'status', readingFilters)}
      <MenuRow
        theme={theme}
        label={'Folder · ' + folderName(draft.folder)}
        onPress={() => setChoosingFolder(true)}
      />
      <View style={styles.row}>
        <View style={styles.flex}>
          <MenuRow
            theme={theme}
            label="Reset"
            onPress={() => setDraft(defaults)}
          />
        </View>
        <View style={styles.flex}>
          <MenuRow
            theme={theme}
            label="Apply"
            accent
            icon="check"
            onPress={() => apply(draft)}
          />
        </View>
      </View>
    </LibrarySheet>
  );
}
const styles = StyleSheet.create({
  group: { gap: 8, marginBottom: 16 },
  heading: { fontSize: 15, fontWeight: '600' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    minHeight: 44,
    justifyContent: 'center',
    borderRadius: 12,
    paddingHorizontal: 12,
  },
  pressed: { opacity: 0.65 },
  flex: { flex: 1 },
});
