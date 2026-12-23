import { hsvToHex } from './colorModel';
import type { Hsv } from './colorModel';

// v14 `openColorPicker` steps: shade 0.02 (Shift 0.1), hue 4° (Shift 20°).
export const SHADE_STEP = { base: 0.02, shift: 0.1 } as const;
export const HUE_STEP = { base: 4, shift: 20 } as const;
// A dragged hue stops short of 360 so the thumb never wraps back to the left end.
const HUE_MAX = 359.9;

const SHADE_KEYS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, 1],
  ArrowDown: [0, -1],
};

const HUE_KEYS: Readonly<Record<string, number>> = {
  ArrowLeft: -1,
  ArrowDown: -1,
  ArrowRight: 1,
  ArrowUp: 1,
};

const clamp = (n: number, max = 1): number => Math.min(max, Math.max(0, n));

/** Saturation from x and value from y (0 at the top), each a 0–1 fraction of the area. */
export function shadeAt(hsv: Hsv, x: number, y: number): Hsv {
  return { ...hsv, s: clamp(x), v: 1 - clamp(y) };
}

/** Hue from x, a 0–1 fraction of the rail. */
export function hueAt(hsv: Hsv, x: number): Hsv {
  return { ...hsv, h: clamp(x * 360, HUE_MAX) };
}

/** Arrows move saturation (left, right) and value (up, down); null for any other key. */
export function shadeByKey(hsv: Hsv, key: string, shift: boolean): Hsv | null {
  const move = SHADE_KEYS[key];
  if (!move) {
    return null;
  }
  const step = shift ? SHADE_STEP.shift : SHADE_STEP.base;
  return { ...hsv, s: clamp(hsv.s + move[0] * step), v: clamp(hsv.v + move[1] * step) };
}

/** Arrows turn the hue, wrapping round 360; null for any other key. */
export function hueByKey(hsv: Hsv, key: string, shift: boolean): Hsv | null {
  const direction = HUE_KEYS[key];
  if (direction === undefined) {
    return null;
  }
  const step = shift ? HUE_STEP.shift : HUE_STEP.base;
  return { ...hsv, h: (hsv.h + direction * step + 360) % 360 };
}

const HUE_STOPS = [0, 60, 120, 180, 240, 300, 360] as const;

/** The hue rail: every hue at full saturation and value, left to right. */
export const hueRail = `linear-gradient(90deg, ${HUE_STOPS.map((h) => hsvToHex({ h, s: 1, v: 1 })).join(', ')})`;

/** The shade area for a hue: white to the pure hue left to right, darkening to black at the bottom. */
export function shadeFill(h: number): string {
  const [white, pure, black] = [
    hsvToHex({ h, s: 0, v: 1 }),
    hsvToHex({ h, s: 1, v: 1 }),
    hsvToHex({ h, s: 0, v: 0 }),
  ];
  return `linear-gradient(to top, ${black}, transparent), linear-gradient(to right, ${white}, ${pure})`;
}
