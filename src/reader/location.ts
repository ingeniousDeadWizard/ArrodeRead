export function location(position?: string) {
  const [page, offset] = (position ?? '').split(':').map(Number);
  return {
    index: Number.isSafeInteger(page) && page >= 0 ? page : 0,
    offset: Number.isFinite(offset) ? Math.min(1, Math.max(0, offset)) : 0,
  };
}

export function readingProgress(
  index: number,
  count: number,
  offset: number,
  scrollable: boolean,
) {
  if (count < 1) return 0;
  return Math.min(1, Math.max(0, (index + (scrollable ? offset : 1)) / count));
}

export function displayPercent(progress: number) {
  return progress >= 1
    ? 100
    : Math.max(0, Math.min(99, Math.round(progress * 100)));
}

export function seekPosition(fraction: number, count: number) {
  const point = Math.max(0, Math.min(1, fraction)) * count;
  const index = Math.max(0, Math.min(count - 1, Math.floor(point)));
  return index + ':' + (point - index).toFixed(6) + ':flow';
}
