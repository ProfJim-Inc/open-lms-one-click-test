import type { BrandLook } from '@open-lms/contracts';
import { INK, readable, toHex, toHsl, wordsOn } from './color';

/** The colors before an admin chooses any, and what the Brand page starts from. */
export const STANDARD_LOOK: BrandLook = { mainColor: '#10515A', accentColor: '#D9A73E' };

export const sameLook = (one: BrandLook, other: BrandLook): boolean =>
  one.mainColor === other.mainColor && one.accentColor === other.accentColor;

/** The few colors a look is made of. `recolor` works out every other one. */
export interface Palette {
  page: string;
  card: string;
  line: string;
  body: string;
  /** The menu. Light words sit on it. */
  rail: string;
  heading: string;
  action: string;
  onAction: string;
  /** Small labels. */
  accent: string;
}

/** Maker's own colors, as they are. */
const STANDARD: Palette = {
  page: '#FCF6EC',
  card: '#FDFBF7',
  line: '#E4DED2',
  body: INK,
  rail: '#10444B',
  heading: '#10515A',
  action: '#10515A',
  onAction: wordsOn('#10515A'),
  accent: '#7E5F2C',
};

const CARD = '#FFFFFF';
/** The menu holds small pale words, so it is held to more than the usual 4.5. */
const RAIL_CONTRAST = 7;
/** Over the 4.5 that is asked for: words also sit on tints and light a little darker than the page. */
export const SMALL_WORDS = 5.5;

/**
 * The menu and buttons take the main color; small labels and the tint of the page take the accent.
 * A color too pale for its place is darkened there, so any two colors make a page that reads well.
 */
export function paletteOf(look: BrandLook): Palette {
  if (sameLook(look, STANDARD_LOOK)) {
    return STANDARD;
  }
  const { mainColor, accentColor } = look;
  const { h, s } = toHsl(accentColor);
  const page = toHex({ h, s: Math.min(s, 0.85), l: 0.973 });
  const action = readable(mainColor, page, SMALL_WORDS);
  return {
    page,
    card: CARD,
    line: toHex({ h, s: Math.min(s, 0.45), l: 0.885 }),
    body: INK,
    rail: readable(mainColor, '#FFFFFF', RAIL_CONTRAST),
    heading: action,
    action,
    onAction: wordsOn(action),
    accent: readable(accentColor, page, SMALL_WORDS),
  };
}
