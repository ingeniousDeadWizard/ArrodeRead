// Hue runs from 0 to 360 degrees. Saturation and value run from 0 to 1.
// Store hex in preferences so existing custom colors still open unchanged.
export type HSV = { hue: number; saturation: number; value: number };

export function fromHex(hex: string, previous?: HSV): HSV {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
  const value = Math.max(r, g, b);
  const delta = value - Math.min(r, g, b);
  // Achromatic colors have no unique hue. Keep the user's last one when
  // they drag through gray or black so the next move restores their color.
  if (!delta)
    return {
      hue: previous?.hue ?? 0,
      saturation: value === 0 ? previous?.saturation ?? 0 : 0,
      value,
    };
  const sector =
    value === r
      ? (g - b) / delta
      : value === g
      ? 2 + (b - r) / delta
      : 4 + (r - g) / delta;
  return { hue: (sector * 60 + 360) % 360, saturation: delta / value, value };
}

export function toHex({ hue, saturation, value }: HSV) {
  const sector = hue / 60;
  const chroma = value * saturation;
  const mid = chroma * (1 - Math.abs((sector % 2) - 1));
  const channels = [
    [chroma, mid, 0],
    [mid, chroma, 0],
    [0, chroma, mid],
    [0, mid, chroma],
    [mid, 0, chroma],
    [chroma, 0, mid],
  ][Math.floor(sector) % 6];
  return (
    '#' +
    channels
      .map(c =>
        Math.round((c + value - chroma) * 255)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
      .toUpperCase()
  );
}
