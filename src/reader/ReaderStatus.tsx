import { useEffect, useState } from 'react';
import { Text, View, StyleSheet } from 'react-native';
import type { ReaderPreferences } from './preferences';
import device from './NativeReaderDevice';
import type { Theme } from '../theme/themes';

type Props = {
  theme: Theme;
  settings: ReaderPreferences;
  progress: number;
  pdf: boolean;
  left: number;
  seconds: number;
};
export function ReaderStatus({
  theme,
  settings: p,
  progress,
  pdf,
  left,
  seconds,
}: Props) {
  const [now, setNow] = useState(new Date());
  const [battery, setBattery] = useState(-1);
  useEffect(() => {
    if (p.status !== 'Details') return;
    function refresh() {
      setNow(new Date());
      if (p.battery)
        device
          ?.battery()
          .then(setBattery)
          .catch(() => setBattery(-1));
    }
    refresh();
    const id = setInterval(refresh, 30000);
    return () => clearInterval(id);
  }, [p.status, p.battery]);
  if (p.status === 'Hidden') return null;
  const minutes =
    seconds > 30 && progress > 0
      ? Math.ceil((seconds * (1 - progress)) / progress / 60)
      : 0;
  const labels = [Math.round(progress * 100) + '%'];
  if (p.clock)
    labels.push(
      now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    );
  if (p.remaining && pdf) labels.push(left + ' pages left');
  if (p.remaining && minutes) labels.push('~' + minutes + ' min left');
  if (p.battery && battery >= 0) labels.push('Battery ' + battery + '%');
  return (
    <View pointerEvents="none">
      {p.status === 'Details' && (
        <Text style={[styles.details, { color: theme.text }]}>
          {labels.join('  ·  ')}
        </Text>
      )}
      <View style={[styles.rail, { backgroundColor: theme.surface }]}>
        <View
          style={[
            styles.bar,
            { backgroundColor: theme.accent, width: `${progress * 100}%` },
          ]}
        />
      </View>
    </View>
  );
}
const styles = StyleSheet.create({
  details: { fontSize: 12, textAlign: 'center', paddingVertical: 4 },
  rail: { height: 3 },
  bar: { height: 3 },
});
