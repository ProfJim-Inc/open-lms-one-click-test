import { describe, expect, it } from 'vitest';
import {
  contrast,
  hexColour,
  hoverShade,
  NOTICEABLE,
  READABLE,
  readableOn,
  textOn,
} from '../colour.js';

/** A sweep through the colour cube, with the greys where white and black text swap. */
function cube(): string[] {
  const steps = [0, 51, 102, 119, 128, 153, 204, 255];
  const hex = (part: number) => part.toString(16).padStart(2, '0');
  return steps.flatMap((red) =>
    steps.flatMap((green) => steps.map((blue) => `#${hex(red)}${hex(green)}${hex(blue)}`)),
  );
}
const darkness = (colour: string): number => contrast(colour, '#FFFFFF');

describe('hexColour', () => {
  it.each([
    ['#10515a', '#10515A'],
    ['#abc', '#AABBCC'],
    ['  #FFFFFF ', '#FFFFFF'],
  ])('reads %s as %s', (given, read) => {
    expect(hexColour(given)).toBe(read);
  });

  it.each([undefined, '', 'teal', '10515A', '#12345', '#GGGGGG', 'rgb(0,0,0)', '#fff;x:url(a)'])(
    'takes %s for no colour',
    (given) => {
      expect(hexColour(given)).toBeUndefined();
    },
  );
});

describe('contrast', () => {
  it.each([
    ['#000000', '#FFFFFF', 21],
    ['#FFFFFF', '#000000', 21],
    ['#777777', '#777777', 1],
    ['#767676', '#FFFFFF', 4.54],
  ])('of %s on %s is %d', (one, other, ratio) => {
    expect(contrast(one, other)).toBeCloseTo(ratio, 2);
  });
});

describe('textOn', () => {
  it.each([
    ['the default teal', '#10515A', '#FFFFFF'],
    ['a dark navy', '#0B1F3A', '#FFFFFF'],
    ['a bright yellow', '#FFD400', '#000000'],
    ['a pale pink', '#FFD6E7', '#000000'],
    ['white', '#FFFFFF', '#000000'],
    ['black', '#000000', '#FFFFFF'],
    ['a mid grey where white only just fails', '#777777', '#000000'],
    ['a mid grey where white only just passes', '#757575', '#FFFFFF'],
  ])('puts readable text on %s', (_what, fill, text) => {
    expect(textOn(fill)).toBe(text);
    expect(contrast(text, fill)).toBeGreaterThanOrEqual(READABLE);
  });

  it('reaches 4.5:1 on every fill of a sweep through the colour cube', () => {
    const lowest = Math.min(...cube().map((fill) => contrast(textOn(fill), fill)));

    expect(lowest).toBeGreaterThanOrEqual(READABLE);
  });
});

describe('hoverShade', () => {
  it.each([
    ['the default teal', '#10515A'],
    ['a bright yellow', '#FFD400'],
    ['a pale pink', '#FFD6E7'],
    ['a mid grey', '#777777'],
    ['white', '#FFFFFF'],
  ])('is a darker shade of %s', (_what, fill) => {
    expect(darkness(hoverShade(fill))).toBeGreaterThan(darkness(fill));
  });

  it.each([
    ['black', '#000000'],
    ['a dark navy', '#0B1F3A'],
  ])('is a lighter shade of %s, where a darker one would not show', (_what, fill) => {
    expect(darkness(hoverShade(fill))).toBeLessThan(darkness(fill));
  });

  it('takes the step the design system takes from its action colour to its hover colour', () => {
    expect(contrast(hoverShade('#10515A'), '#0B3E45')).toBeLessThan(1.01);
  });

  it('can be told from the fill, and takes readable text, on every fill of the sweep', () => {
    const shades = cube().map((fill) => ({ fill, shade: hoverShade(fill) }));

    const faintest = Math.min(...shades.map(({ fill, shade }) => contrast(shade, fill)));
    const hardest = Math.min(...shades.map(({ shade }) => contrast(textOn(shade), shade)));
    expect(faintest).toBeGreaterThanOrEqual(NOTICEABLE);
    expect(hardest).toBeGreaterThanOrEqual(READABLE);
    for (const { shade } of shades) {
      expect(hexColour(shade)).toBe(shade);
    }
  });
});

describe('readableOn', () => {
  const PAPER = '#FCF6EC';
  const DARK = '#1A1D1C';

  it('keeps a colour that already reads on the background', () => {
    expect(readableOn('#10515A', PAPER)).toBe('#10515A');
  });

  it.each([
    ['a bright yellow on paper', '#FFD400', PAPER],
    ['a pale pink on paper', '#FFD6E7', PAPER],
    ['the default teal on the dark page', '#10515A', DARK],
    ['a dark navy on the dark page', '#0B1F3A', DARK],
    ['the background itself', PAPER, PAPER],
  ])('moves %s until it reads', (_what, colour, background) => {
    const moved = readableOn(colour, background);
    expect(moved).not.toBe(colour);
    expect(contrast(moved, background)).toBeGreaterThanOrEqual(READABLE);
  });

  it('lightens on a dark background and darkens on a light one', () => {
    expect(contrast(readableOn('#10515A', DARK), '#000000')).toBeGreaterThan(
      contrast('#10515A', '#000000'),
    );
    expect(contrast(readableOn('#FFD400', PAPER), '#FFFFFF')).toBeGreaterThan(
      contrast('#FFD400', '#FFFFFF'),
    );
  });
});
