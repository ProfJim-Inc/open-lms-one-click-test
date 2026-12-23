type Rgb = readonly [number, number, number];

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
const WHITE = '#FFFFFF';
const BLACK = '#000000';
/** WCAG 2.2 AA for text of ordinary size. */
export const READABLE = 4.5;
/** The least two fills must differ for the eye to tell one from the other. */
export const NOTICEABLE = 1.2;
// How far the design system's hover colour is from its action colour, on the way to black.
const HOVER_STEP = 0.235;

/** A colour written as #rgb or #rrggbb, in the long upper-case form; nothing for anything else. */
export function hexColour(value: string | undefined): string | undefined {
  const given = value?.trim() ?? '';
  if (!HEX.test(given)) {
    return undefined;
  }
  const digits = given.slice(1);
  const long = digits.length === 3 ? [...digits].map((digit) => digit + digit).join('') : digits;
  return `#${long.toUpperCase()}`;
}

const rgbOf = (hex: string): Rgb =>
  [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16)) as unknown as Rgb;

const hexOf = (rgb: Rgb): string =>
  `#${rgb.map((part) => Math.round(part).toString(16).padStart(2, '0')).join('')}`.toUpperCase();

function luminance(hex: string): number {
  const [red, green, blue] = rgbOf(hex).map((part) => {
    const share = part / 255;
    return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

/** The WCAG contrast ratio of two colours, from 1 (the same) to 21 (black on white). */
export function contrast(one: string, other: string): number {
  const [light, dark] = [luminance(one), luminance(other)].sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
}

/** White or black, whichever reads better on the fill. One of them always reaches 4.5:1. */
export const textOn = (fill: string): string =>
  contrast(WHITE, fill) >= contrast(BLACK, fill) ? WHITE : BLACK;

const mix = (from: Rgb, to: Rgb, share: number): Rgb =>
  from.map((part, at) => part + (to[at] - part) * share) as unknown as Rgb;

/**
 * The colour itself when it reads on the background, otherwise the nearest step towards black
 * or white that does: a brand colour stays recognisable and its text stays readable.
 */
export function readableOn(colour: string, background: string): string {
  const towards = rgbOf(textOn(background));
  for (let share = 0; share < 1; share += 0.05) {
    const tried = hexOf(mix(rgbOf(colour), towards, share));
    if (contrast(tried, background) >= READABLE) {
      return tried;
    }
  }
  return textOn(background);
}

/**
 * The fill a button takes under the pointer: a step darker, or a step lighter for a fill so dark
 * that a darker one would not show.
 */
export function hoverShade(fill: string): string {
  const [darker, lighter] = [BLACK, WHITE].map((end) =>
    hexOf(mix(rgbOf(fill), rgbOf(end), HOVER_STEP)),
  );
  return contrast(darker, fill) >= NOTICEABLE ? darker : lighter;
}
