import { useEffect, useState } from 'react';
import { Text, StyleSheet } from 'react-native';
import type { ReaderPreferences } from './preferences';
import type { PageCount } from './pagination';
import device from './NativeReaderDevice';
import type { Theme } from '../theme/themes';

type Props = {
  theme: Theme;
  settings: ReaderPreferences;
  progress: number;
  pages: PageCount;
  seconds: number;
};
export function ReaderStatus({
  theme,
  settings: p,
  progress,
  pages,
  seconds,
}: Props) {
  const [now, setNow] = useState(new Date());
  const [battery, setBattery] = useState(-1);
  useEffect(() => {
    if (!p.clock && !p.battery) return;
    function refresh() {
      setNow(new Date());
      if (p.battery)
        device
          ?.battery?.()
          .then(setBattery)
          .catch(() => setBattery(-1));
    }
    refresh();
    const id = setInterval(refresh, 30000);
    return () => clearInterval(id);
  }, [p.clock, p.battery]);
  const minutes =
    seconds > 30 && progress > 0
      ? Math.ceil((seconds * (1 - progress)) / progress / 60)
      : 0;
  const labels: string[] = [];
  if (p.clock)
    labels.push(
      now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    );
  if (p.remaining) labels.push(pages.total - pages.page + ' pages left');
  if (p.remaining && minutes) labels.push('~' + minutes + ' min left');
  if (p.battery && battery >= 0) labels.push('Battery ' + battery + '%');
  if (!labels.length) return null;
  return (
    <Text pointerEvents="none" style={[styles.details, { color: theme.text }]}>
      {labels.join('  ·  ')}
    </Text>
  );
}
const styles = StyleSheet.create({
  details: {
    fontSize: 12,
    textAlign: 'center',
    paddingTop: 8,
    paddingHorizontal: 14,
  },
});
