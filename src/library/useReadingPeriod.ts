import { createAsyncStorage } from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import type { CatalogBook } from '../documents/NativeBookCatalog';
import type { ReadingPeriod } from './collections';

const storage = createAsyncStorage('reading_statistics');

async function loadPeriod(): Promise<ReadingPeriod> {
  const { period } = await storage.getMany(['period']);
  if (!period) return { since: 0, seconds: {} };
  const value = JSON.parse(period);
  if (
    !Number.isFinite(value?.since) ||
    !value.seconds ||
    typeof value.seconds !== 'object' ||
    Array.isArray(value.seconds) ||
    !Object.values(value.seconds).every(
      n => typeof n === 'number' && Number.isFinite(n) && n >= 0,
    )
  )
    throw new Error('Invalid statistics period');
  return value;
}

export function useReadingPeriod(refreshKey: number) {
  const [period, setPeriod] = useState<ReadingPeriod>();
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    // A pull retries a failed read. New book totals come from the catalog.
    if (period) return;
    let active = true;
    loadPeriod()
      .then(value => {
        if (active) setPeriod(value);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [refreshKey, period]);

  async function reset(books: CatalogBook[]) {
    if (!period || saving) return false;
    setSaving(true);
    // Keep prior offsets if a book has temporarily left Library.
    const seconds = { ...period.seconds };
    for (const book of books) {
      if (book.openedAt || book.readSeconds)
        seconds[book.id] = book.readSeconds ?? 0;
    }
    const next: ReadingPeriod = { since: Date.now(), seconds };
    try {
      await storage.setMany({ period: JSON.stringify(next) });
      setPeriod(next);
      return true;
    } catch {
      return false;
    } finally {
      setSaving(false);
    }
  }

  return { period, failed, saving, reset };
}
