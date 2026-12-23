/** Hex colour, normalised to `#RRGGBB` upper case. */
export type HexColour = string;

export interface ContrastCheck {
  /** Unrounded WCAG ratio, 1 to 21. */
  ratio: number;
  /** Whether the ratio meets `minimum`. */
  passes: boolean;
  minimum: number;
}

const HEX = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i;

/** `#RRGGBB` for a 3- or 6-digit hex with or without `#`; null when it is not one. */
export function parseHex(text: string): HexColour | null {
  const match = HEX.exec(text.trim());
  if (!match?.[1]) {
    return null;
  }
  const digits = match[1].length === 3 ? [...match[1]].map((c) => c + c).join('') : match[1];
  return `#${digits.toUpperCase()}`;
}

export function hexToRgb(hex: HexColour): [number, number, number] {
  const n = Number.parseInt(parseHex(hex)?.slice(1) ?? '0', 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function linear(channel: number): number {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** WCAG relative luminance, 0 (black) to 1 (white). */
export function relativeLuminance(hex: HexColour): number {
  const [r, g, b] = hexToRgb(hex).map(linear) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two colours, in either order. */
export function contrastRatio(a: HexColour, b: HexColour): number {
  const [light, dark] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x);
  return ((light ?? 0) + 0.05) / ((dark ?? 0) + 0.05);
}

/** Ratio and pass/fail against `minimum` (4.5 for AA body text, 3 for large text and UI). */
export function contrastCheck(fg: HexColour, bg: HexColour, minimum = 4.5): ContrastCheck {
  const ratio = contrastRatio(fg, bg);
  return { ratio, passes: ratio >= minimum, minimum };
}

export function sameColour(a: string, b: string): boolean {
  const x = parseHex(a);
  return x !== null && x === parseHex(b);
}

/** Recent colours with `hex` first, no duplicates, at most `max`. */
export function pushRecent(list: readonly string[], hex: string, max = 8): HexColour[] {
  const colour = parseHex(hex);
  const rest = list.map((c) => parseHex(c)).filter((c): c is HexColour => c !== null);
  if (colour === null) {
    return [...new Set(rest)].slice(0, max);
  }
  return [...new Set([colour, ...rest])].slice(0, max);
}

/** Hue 0–360, saturation and value 0–1. */
export interface Hsv {
  h: number;
  s: number;
  v: number;
}

export type Rgb = readonly [number, number, number];

const byte = (channel: number): string =>
  Math.round(Math.min(255, Math.max(0, channel)))
    .toString(16)
    .padStart(2, '0');

/** `#RRGGBB` from channels, each rounded and clamped to 0–255. */
export function rgbToHex([r, g, b]: Rgb): HexColour {
  return `#${byte(r)}${byte(g)}${byte(b)}`.toUpperCase();
}

function sectorOf([r, g, b]: Rgb, max: number, delta: number): number {
  if (max === r) {
    return (g - b) / delta;
  }
  if (max === g) {
    return (b - r) / delta + 2;
  }
  return (r - g) / delta + 4;
}

function hueOf(rgb: Rgb, max: number, delta: number): number {
  if (delta === 0) {
    return 0;
  }
  return (sectorOf(rgb, max, delta) * 60 + 360) % 360;
}

export function rgbToHsv(rgb: Rgb): Hsv {
  const max = Math.max(...rgb);
  const delta = max - Math.min(...rgb);
  return { h: hueOf(rgb, max, delta), s: max === 0 ? 0 : delta / max, v: max / 255 };
}

export function hsvToRgb({ h, s, v }: Hsv): [number, number, number] {
  const k = (n: number): number => (n + h / 60) % 6;
  const channel = (n: number): number =>
    255 * v * (1 - s * Math.max(0, Math.min(k(n), 4 - k(n), 1)));
  return [channel(5), channel(3), channel(1)];
}

export const hexToHsv = (hex: HexColour): Hsv => rgbToHsv(hexToRgb(hex));

export const hsvToHex = (hsv: Hsv): HexColour => rgbToHex(hsvToRgb(hsv));
