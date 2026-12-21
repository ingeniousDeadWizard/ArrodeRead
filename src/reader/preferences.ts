import {
  decodeMarks,
  markKey,
  readerStorage as storage,
  writeMarks,
  type Mark,
} from './marks';
export type { Mark } from './marks';
import { useCallback, useEffect, useState, useRef } from 'react';
import type { Theme } from '../theme/themes';
import device from './NativeReaderDevice';

// Keep stored identifiers stable when adding choices or changing their labels.
export const typefaces = {
  'sans-serif': 'Sans serif',
  serif: 'Serif',
  monospace: 'Monospace',
  'sans-serif-condensed': 'Condensed',
  'serif-monospace': 'Serif Mono',
  casual: 'Casual',
  cursive: 'Cursive',
  custom: 'Custom',
} as const;
export const pagePresets = {
  Light: { paper: '#FFFFFF', ink: '#252829' },
  Paper: { paper: '#F7EFDF', ink: '#3E3026' },
  Parchment: { paper: '#EFE0BA', ink: '#40321F' },
  Sepia: { paper: '#F6E9CD', ink: '#493423' },
  Sage: { paper: '#E1EBDE', ink: '#20372E' },
  Mist: { paper: '#DFEAF3', ink: '#223445' },
  Midnight: { paper: '#111B30', ink: '#D5E1F0' },
  Dark: { paper: '#111316', ink: '#E9E6E0' },
} as const;
export const fontNames = Object.keys(typefaces) as (keyof typeof typefaces)[];
export const paletteNames = [
  'App',
  ...(Object.keys(pagePresets) as (keyof typeof pagePresets)[]),
  'Custom',
] as const;

export type ReaderPreferences = {
  font: keyof typeof typefaces;
  size: number;
  spacing: number;
  paragraph: number;
  margin: number;
  align: 'left' | 'justify' | 'center';
  palette: (typeof paletteNames)[number];
  paper: string;
  ink: string;
  brightness: number;
  orientation: 'auto' | 'portrait' | 'landscape';
  status: 'Hidden' | 'Progress' | 'Details';
  clock: boolean;
  battery: boolean;
  remaining: boolean;
  awake: boolean;
};
export const defaults: ReaderPreferences = {
  font: 'sans-serif',
  size: 20,
  spacing: 1.55,
  paragraph: 10,
  margin: 22,
  align: 'left',
  palette: 'App',
  paper: '#FAF3DF',
  ink: '#302519',
  brightness: -1,
  orientation: 'auto',
  status: 'Progress',
  clock: true,
  battery: true,
  remaining: true,
  awake: true,
};
export const isColor = (value: string) => /^#[0-9a-f]{6}$/i.test(value);

function luminance(hex: string) {
  return [1, 3, 5].reduce((sum, i, k) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return (
      sum +
      [0.2126, 0.7152, 0.0722][k] *
        (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
    );
  }, 0);
}
export function readable(paper: string, ink: string) {
  if (!isColor(paper) || !isColor(ink)) return false;
  const a = luminance(paper),
    b = luminance(ink);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) >= 4.5;
}

export function readingColors(theme: Theme, p: ReaderPreferences): Theme {
  if (p.palette === 'App') return theme;
  const { paper: background, ink: text } =
    p.palette === 'Custom' ? p : pagePresets[p.palette];
  if (!readable(background, text)) return theme;
  const dark = luminance(background) < luminance(text);
  return {
    ...theme,
    background,
    text,
    dark,
    surface: background,
    accent: readable(background, theme.accent) ? theme.accent : text,
  };
}

export function parseReaderSettings(raw?: string | null) {
  const result = { ...defaults };
  if (!raw) return result;
  try {
    const data = JSON.parse(raw);
    for (const key of ['clock', 'battery', 'remaining', 'awake'] as const) {
      if (typeof data[key] === 'boolean') result[key] = data[key];
    }
    if (fontNames.includes(data.font)) result.font = data.font;
    if (paletteNames.includes(data.palette)) result.palette = data.palette;
    if (['auto', 'portrait', 'landscape'].includes(data.orientation))
      result.orientation = data.orientation;
    if (['left', 'justify', 'center'].includes(data.align))
      result.align = data.align;
    if (['Hidden', 'Progress', 'Details'].includes(data.status))
      result.status = data.status;
    if (readable(data.paper, data.ink)) {
      result.ink = data.ink;
      result.paper = data.paper;
    }
    const bounds = {
      size: [12, 40],
      spacing: [1.2, 2.2],
      paragraph: [0, 36],
      margin: [0, 56],
      brightness: [-1, 1],
    };
    for (const key of Object.keys(bounds) as (keyof typeof bounds)[]) {
      const value = data[key];
      if (
        Number.isFinite(value) &&
        value >= bounds[key][0] &&
        value <= bounds[key][1]
      )
        result[key] = value;
    }
  } catch {
    return { ...defaults };
  }
  return result;
}

export type ReadingStyle = Pick<ReaderPreferences, 'font' | 'palette' | 'size'>;

export async function saveReadingStyle(style: ReadingStyle) {
  const { preferences } = await storage.getMany(['preferences']);
  const previous = parseReaderSettings(preferences);
  await storage.setMany({
    preferences: JSON.stringify({ ...previous, ...style }),
  });
}

export function useReaderPreferences(id: string) {
  const [settings, setSettings] = useState(defaults);
  const latest = useRef(defaults);
  const pending = useRef(false);
  const [font, setFont] = useState<string>();
  const [marks, setMarks] = useState<Mark[]>([]);
  const [ready, setReady] = useState(false);
  const [warning, setWarning] = useState('');
  const key = markKey(id);
  const writable = useRef(false);
  const writing = useRef(false);
  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const saved = await storage.getMany(['preferences', key]);
        const prefs = parseReaderSettings(saved.preferences);
        const records = decodeMarks(saved[key]);
        if (!active) return;
        writable.current = true;
        setMarks(records);
        latest.current = prefs;
        setSettings(prefs);
        if (prefs.font === 'custom' && device) {
          const family = await device.font('');
          if (active) setFont(family);
        }
      } catch {
        if (active) setWarning('Some reading settings could not be loaded.');
      } finally {
        if (active) setReady(true);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [key]);
  // Dragging updates the page live. Persist once on release or interruption.
  const flush = useCallback(() => {
    if (!pending.current) return;
    pending.current = false;
    storage
      .setMany({ preferences: JSON.stringify(latest.current) })
      .catch(() => setWarning('Settings changed for this session only.'));
  }, []);
  useEffect(() => flush, [flush]);
  function update(patch: Partial<ReaderPreferences>, preview = false) {
    const keys = Object.keys(patch) as (keyof ReaderPreferences)[];
    if (keys.some(field => latest.current[field] !== patch[field])) {
      latest.current = { ...latest.current, ...patch };
      pending.current = true;
      setSettings(latest.current);
    }
    if (!preview) flush();
  }
  const saveMarks = useCallback(
    async (next: Mark[]) => {
      if (!writable.current || writing.current) {
        setWarning('Annotations unavailable. Reopen this book and try again.');
        return false;
      }
      writing.current = true;
      try {
        await writeMarks(id, next);
        setMarks(next);
        return true;
      } catch {
        setWarning('Couldn’t save the bookmark or note.');
        return false;
      } finally {
        writing.current = false;
      }
    },
    [id],
  );
  return {
    settings,
    update,
    flush,
    font,
    setFont,
    marks,
    saveMarks,
    ready,
    warning,
    setWarning,
  };
}
