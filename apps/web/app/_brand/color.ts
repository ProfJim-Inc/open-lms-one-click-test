import { contrastRatio, hexToRgb, rgbToHex } from '@open-lms/maker-ui';

/** A color as hue (0 to 360), saturation and lightness (0 to 1). */
export interface Hsl {
  h: number;
  s: number;
  l: number;
}

const clamp = (value: number, min = 0, max = 1): number => Math.min(max, Math.max(min, value));

function hueOf([r, g, b]: readonly [number, number, number], max: number, range: number): number {
  if (range === 0) {
    return 0;
  }
  if (max === r) {
    return (60 * ((g - b) / range) + 360) % 360;
  }
  return max === g ? 60 * ((b - r) / range) + 120 : 60 * ((r - g) / range) + 240;
}

export function toHsl(hex: string): Hsl {
  const [r, g, b] = hexToRgb(hex).map((channel) => channel / 255) as [number, number, number];
  const max = Math.max(r, g, b);
  const range = max - Math.min(r, g, b);
  const l = max - range / 2;
  const s = range === 0 ? 0 : range / (1 - Math.abs(2 * l - 1));
  return { h: hueOf([r, g, b], max, range), s: clamp(s), l };
}

export function toHex({ h, s, l }: Hsl): string {
  const reach = clamp(s) * Math.min(clamp(l), 1 - clamp(l));
  const channel = (n: number): number => {
    const k = (n + (((h % 360) + 360) % 360) / 30) % 12;
    return Math.round(255 * (clamp(l) - reach * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  };
  return rgbToHex([channel(0), channel(8), channel(4)]);
}

const STEP = 0.01;

/** `color`, moved toward black or white only as far as it must be to read well on `on`. */
export function readable(color: string, on: string, minimum = 4.5): string {
  const start = toHsl(color);
  const step = toHsl(on).l > 0.5 ? -STEP : STEP;
  let now = color;
  for (let l = start.l; contrastRatio(now, on) < minimum && l >= 0 && l <= 1;) {
    l += step;
    now = toHex({ ...start, l });
  }
  return now;
}

export const INK = '#1A1D1C';
export const CREAM = '#FDFBF7';

/** Words on a filled color: light when they read on it, else dark. Black or white always do. */
export const wordsOn = (fill: string): string =>
  [CREAM, INK, '#FFFFFF', '#000000'].find((words) => contrastRatio(words, fill) >= 4.5) ?? INK;
