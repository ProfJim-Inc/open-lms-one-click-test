import { describe, expect, it } from 'vitest';
import { hexToHsv, hsvToHex, hsvToRgb, rgbToHex, rgbToHsv } from '../colorModel';
import type { Hsv } from '../colorModel';

// [hex, hsv] pairs that round-trip exactly: primaries, greys and the Maker teal.
const PAIRS: readonly [string, Hsv][] = [
  ['#FF0000', { h: 0, s: 1, v: 1 }],
  ['#FFFF00', { h: 60, s: 1, v: 1 }],
  ['#00FF00', { h: 120, s: 1, v: 1 }],
  ['#00FFFF', { h: 180, s: 1, v: 1 }],
  ['#0000FF', { h: 240, s: 1, v: 1 }],
  ['#FF00FF', { h: 300, s: 1, v: 1 }],
  ['#FFFFFF', { h: 0, s: 0, v: 1 }],
  ['#000000', { h: 0, s: 0, v: 0 }],
  ['#808080', { h: 0, s: 0, v: 128 / 255 }],
];

describe('rgbToHex', () => {
  it.each([
    [[255, 255, 255], '#FFFFFF'],
    [[16, 81, 90], '#10515A'],
    [[0.4, 254.6, 9.5], '#00FF0A'],
    [[-3, 300, 128], '#00FF80'],
  ] as const)('%j → %s', (rgb, hex) => {
    expect(rgbToHex(rgb)).toBe(hex);
  });
});

describe('hexToHsv and hsvToHex', () => {
  it.each(PAIRS)('%s ↔ %j', (hex, hsv) => {
    const out = hexToHsv(hex);
    expect(out.h).toBeCloseTo(hsv.h, 6);
    expect(out.s).toBeCloseTo(hsv.s, 6);
    expect(out.v).toBeCloseTo(hsv.v, 6);
    expect(hsvToHex(hsv)).toBe(hex);
  });

  it.each(['#10515A', '#A9803E', '#123456', '#FCF6EC', '#7F7F7F', '#E6194B'])(
    'round-trips %s through HSV',
    (hex) => {
      expect(hsvToHex(hexToHsv(hex))).toBe(hex);
    },
  );

  it('places the Maker teal at its hue, saturation and value', () => {
    const { h, s, v } = hexToHsv('#10515A');
    expect(h).toBeCloseTo(187.3, 1);
    expect(s).toBeCloseTo(0.822, 3);
    expect(v).toBeCloseTo(0.353, 3);
  });
});

describe('hsvToRgb and rgbToHsv', () => {
  it.each([
    [{ h: 30, s: 1, v: 1 }, [255, 127.5, 0]],
    [{ h: 210, s: 0.5, v: 0.8 }, [102, 153, 204]],
    [{ h: 360, s: 1, v: 1 }, [255, 0, 0]],
    [{ h: 359.9, s: 1, v: 1 }, [255, 0, 0.425]],
  ] as const)('%j → %j', (hsv, rgb) => {
    const out = hsvToRgb(hsv);
    rgb.forEach((channel, i) => expect(out[i]).toBeCloseTo(channel, 1));
  });

  it('keeps hue in 0–360 for colours with blue above green', () => {
    expect(rgbToHsv([255, 0, 128]).h).toBeCloseTo(329.9, 1);
  });
});
