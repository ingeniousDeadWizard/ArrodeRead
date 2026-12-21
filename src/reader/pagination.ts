import { location, seekPosition } from './location';
export type PageCount = { page: number; total: number; estimated: boolean };

export function pageLabel({ page, total, estimated }: PageCount) {
  return 'Page ' + page + ' of ' + (estimated ? '≈' : '') + total;
}

// Continuous text has no physical pages. A page is one viewport of laid-out
// content. Use the measured average for sections we haven't visited yet.
export class Pagination {
  private heights = new Map<number, number>();
  private sum = 0;
  private viewport = 0;
  private prefix?: { index: number; distance: number };
  constructor(private count: number, private pdf: boolean) {}
  measure(index: number, height: number, viewport: number) {
    if (this.pdf || height <= 0 || viewport <= 0) return;
    this.viewport = viewport;
    if (this.heights.get(index) === height) return;
    this.prefix = undefined;
    this.sum += height - (this.heights.get(index) ?? 0);
    this.heights.set(index, height);
  }
  private get average() {
    return this.sum / this.heights.size;
  }
  private get totalHeight() {
    return this.average * this.count;
  }
  get total() {
    return this.pdf || !this.viewport
      ? this.count
      : Math.ceil(this.totalHeight / this.viewport);
  }
  private distance(position: string) {
    const { index, offset } = location(position);
    // Consecutive scroll samples normally share a section. Recompute
    // its starting distance only when the section or measurements change.
    if (this.prefix?.index !== index) {
      let y = index * this.average;
      for (const [i, h] of this.heights) if (i < index) y += h - this.average;
      this.prefix = { index, distance: y };
    }
    return (
      this.prefix.distance + offset * (this.heights.get(index) ?? this.average)
    );
  }
  progress(position: string, fallback: number) {
    if (this.pdf || !this.viewport || fallback === 1) return fallback;
    return Math.max(
      0,
      Math.min(0.999999, this.distance(position) / this.totalHeight),
    );
  }
  at(position: string, end = false): PageCount {
    const estimated = !this.pdf && this.heights.size < this.count;
    const page =
      this.pdf || !this.viewport
        ? location(position).index + 1
        : Math.floor((this.distance(position) + 0.001) / this.viewport) + 1;
    return {
      page: end ? this.total : Math.min(page, this.total),
      total: this.total,
      estimated,
    };
  }
  position(page: number) {
    if (this.pdf || !this.viewport) return `${page - 1}:0:flow:0`;
    return this.positionAt((page - 1) * this.viewport);
  }
  seek(fraction: number) {
    const point = Math.max(0, Math.min(1, fraction));
    if (this.pdf || !this.viewport) return seekPosition(point, this.count);
    return this.positionAt(point * this.totalHeight);
  }
  private positionAt(remaining: number) {
    for (let i = 0; i < this.count; i++) {
      const h = this.heights.get(i) ?? this.average;
      if (remaining < h) return `${i}:${(remaining / h).toFixed(6)}:flow`;
      remaining -= h;
    }
    return seekPosition(1, this.count);
  }
}
