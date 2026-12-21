export type Point = { x: number; y: number };
export type Magnification = {
  scale: number;
  left: number;
  // Cumulative adjustments in unscaled document units. Normal scrolling
  // stays native and independent of the pinch gesture.
  shift: number;
};
export const originalSize: Magnification = { scale: 1, left: 0, shift: 0 };

export function magnify(
  base: Magnification,
  ratio: number,
  from: Point,
  to: Point,
  width: number,
): Magnification {
  const scale = Math.max(1, Math.min(3, base.scale * ratio));
  // Keep the point between the fingers fixed as the image grows.
  const left = ((base.left + from.x) * scale) / base.scale - to.x;
  return {
    scale,
    left: Math.max(0, Math.min(width * (scale - 1), left)),
    shift: base.shift + from.y / base.scale - to.y / scale,
  };
}
