// @vitest-environment node
import type { BrandLook } from '@open-lms/contracts';
import {
  contrastRatio,
  createMakerTheme,
  hexToRgb,
  makerThemeOptions,
  rgbToHex,
} from '@open-lms/maker-ui';
import { describe, expect, it } from 'vitest';
import { readable, toHex, toHsl, wordsOn } from '../color';
import { learnerStyle } from '../learner-colors';
import { paletteOf, STANDARD_LOOK } from '../palette';
import { recolor } from '../recolor';

/** Brands an organisation might bring, the hard ones too: very pale, very dark, no hue at all. */
const PAIRS = [
  ['#10515A', '#D9A73E'],
  ['#7A1F2B', '#C2410C'],
  ['#FFE600', '#FFF59D'],
  ['#000000', '#000000'],
  ['#FFFFFF', '#FFFFFF'],
  ['#00AEEF', '#EC008C'],
  ['#808080', '#777777'],
] as const;
const own = ([mainColor, accentColor]: readonly [string, string]): BrandLook => ({
  mainColor,
  accentColor,
});
const themed = (look: BrandLook) =>
  createMakerTheme(...((recolor(makerThemeOptions(), look) ?? []) as object[]));
const LOOKS = PAIRS.map(own);

/** `color` lying over `page` as light, as the admin page's ground has it. */
function lit(page: string, color: string, share: number): string {
  const [over, under] = [hexToRgb(color), hexToRgb(page)];
  const mix = (at: 0 | 1 | 2): number => Math.round(over[at] * share + under[at] * (1 - share));
  return rgbToHex([mix(0), mix(1), mix(2)]);
}

describe('colors', () => {
  it.each(['#10515A', '#D9A73E', '#FFFFFF', '#000000', '#7A1F2B'])('%s survives a trip', (hex) => {
    expect(toHex(toHsl(hex))).toBe(hex);
  });

  it('changes a color only when it does not read', () => {
    expect(readable('#10515A', '#FFFFFF')).toBe('#10515A');
    expect(contrastRatio(readable('#FFE600', '#FFFFFF'), '#FFFFFF')).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(readable('#101010', '#0F1A1C'), '#0F1A1C')).toBeGreaterThanOrEqual(4.5);
  });

  it('finds words for any button', () => {
    for (const fill of PAIRS.flat()) {
      expect(contrastRatio(wordsOn(fill), fill)).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe('a look', () => {
  it('leaves the standard look alone', () => {
    expect(recolor(makerThemeOptions(), STANDARD_LOOK)).toBeNull();
    expect(learnerStyle(null)).toEqual({});
    expect(learnerStyle(STANDARD_LOOK)).toEqual({});
  });

  it.each(LOOKS)('$mainColor $accentColor reads well everywhere', (look) => {
    const { maker } = themed(look);
    const { text, surface, scale, rail, additive } = maker;
    const small = paletteOf(look).accent;
    const pairs = [
      [text.primary, surface.page],
      [small, surface.page],
      [text.primary, surface.card],
      [text.secondary, surface.page],
      [text.secondary, surface.card],
      [text.onAction, surface.action],
      [scale.teal['400'], surface.page],
      [scale.teal['700'], surface.page],
      [scale.teal['800'], surface.page],
      [scale.ink['700'], surface.page],
      [additive.card.iconTile.ink, surface.page],
      [additive.shell.onRail, rail.bg],
      [additive.shell.onRail, additive.shell.rail.barTop],
      [additive.shell.onRail, additive.shell.rail.barBottom],
    ] as const;
    for (const [words, ground] of pairs) {
      expect(contrastRatio(words, ground), `${words} on ${ground}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it.each(LOOKS)(
    '$mainColor $accentColor reads well where the light on the page is strongest',
    (look) => {
      const { text, surface, scale } = themed(look).maker;
      const [teal, gold] = [scale.teal['300'], scale.gold['400']];
      const grounds = [
        lit(surface.page, teal, 0.12),
        // The middle of the gold light, with what reaches it of the two others.
        lit(lit(surface.page, gold, 0.13), teal, 0.06),
      ];
      for (const ground of grounds) {
        for (const words of [
          text.primary,
          text.secondary,
          paletteOf(look).accent,
          scale.teal['700'],
        ]) {
          expect(contrastRatio(words, ground), `${words} on ${ground}`).toBeGreaterThanOrEqual(4.5);
        }
      }
    },
  );

  it('gives the menu and buttons the main color, darkened only when it is too pale', () => {
    const { rail, action } = paletteOf(own(['#7A1F2B', '#C2410C']));
    expect([rail, action]).toEqual(['#7A1F2B', '#7A1F2B']);
    const pale = paletteOf(own(['#FFE600', '#FFF59D']));
    expect(contrastRatio(pale.action, pale.page)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio('#FFFFFF', pale.rail)).toBeGreaterThanOrEqual(7);
  });

  it('gives learners the button color, and dark glass in the hue of the menu', () => {
    const style = learnerStyle(own(['#7A1F2B', '#C2410C']));
    expect(style['--solid']).toBe('#C2410C');
    const tint = (style['--tint'] ?? '').split(' ').map(Number);
    expect(Math.max(...tint)).toBeLessThan(40);
  });
});
