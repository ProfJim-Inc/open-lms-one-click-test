import type { BrandLook } from '@open-lms/contracts';
import { contrastRatio, hexToRgb, rgbToHex } from '@open-lms/maker-ui';
import { readable, toHex, toHsl, type Hsl } from './color';
import { paletteOf, sameLook, SMALL_WORDS, STANDARD_LOOK, type Palette } from './palette';

/*
 * Maker's theme is some two hundred colors of three kinds: teal, gold, and warm paper to ink.
 * A brand gives each kind another base, and every color keeps its distance from that base, so a
 * hover stays a little darker than the button and an edge a little darker than its card.
 */

/** The lightness of Maker's own base teal and gold. */
const TEAL = 0.208;
const GOLD = 0.547;

const COLOR = /#[0-9a-f]{6}\b|rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/gi;

/** Not the brand's: shadows, the shades on buttons, the splash, and words that sit on the menu. */
const LEAVE =
  /shadow|ring\.|scrim|translucent|splash|colourThumb|gradients\.action(Primary|Danger)|onDark|OnDark|onRail|border\.inverse/i;
const ON_RAIL = /(^|\.)rail\./;
const ACTION =
  /palette\.primary|surface\.(action(Hover|Pressed)?|selected)$|scale\.teal\.800|toggleOn|rangeFill|uploadProgress/;
const ON_ACTION = /text\.onAction|primary\.contrastText/;
const STATUS = /(status|lozenge|notice|palette)\.(warning|error|success)|message(Warning|Error)/;

type Kind = 'teal' | 'gold' | 'neutral' | 'other';

function kindOf({ h, s, l }: Hsl): Kind {
  // The grays of Maker's ink lean a little to teal.
  if (s < 0.12 || l > 0.985) {
    return 'neutral';
  }
  if (h >= 165 && h <= 210) {
    return 'teal';
  }
  if (h >= 28 && h <= 60) {
    return l > 0.8 || s < 0.32 ? 'neutral' : 'gold';
  }
  return 'other';
}

/** `base` for the anchor's own lightness; others keep their place between black and white. */
function along(base: string, l: number, anchor: number): string {
  const { h, s, l: own } = toHsl(base);
  const light = l > anchor ? own + (1 - own) * ((l - anchor) / (1 - anchor)) : own * (l / anchor);
  return toHex({ h, s: l > 0.8 ? Math.min(s, 0.5) : s, l: light });
}

function neutral({ s, l }: Hsl, palette: Palette): string {
  const line = toHsl(palette.line);
  return toHex({ h: line.h, s: l > 0.75 ? line.s : Math.min(s, line.s), l });
}

function teal(color: Hsl, path: string, palette: Palette): string {
  if (ON_RAIL.test(path)) {
    return along(palette.rail, color.l, TEAL);
  }
  return along(ACTION.test(path) ? palette.action : palette.heading, color.l, TEAL);
}

function gold(color: Hsl, palette: Palette): string {
  const own = along(palette.accent, color.l, Math.min(GOLD, color.l));
  // Below this Maker's golds are words, so they must read on the page.
  return color.l < 0.4 ? palette.accent : own;
}

const WORDS = 4.5;

/** As light as teal is not as easy to read as teal: a yellow of the same lightness is far paler. */
function asReadable(own: string, hex: string, page: string): string {
  const { page: before } = paletteOf(STANDARD_LOOK);
  return contrastRatio(hex, before) < WORDS - 0.1 ? own : readable(own, page, SMALL_WORDS);
}

function newColor(hex: string, path: string, palette: Palette): string {
  const color = toHsl(hex);
  const kind = STATUS.test(path) ? 'other' : kindOf(color);
  if (kind === 'teal') {
    const own = teal(color, path, palette);
    return ON_RAIL.test(path) ? own : asReadable(own, hex, palette.page);
  }
  if (kind === 'gold') {
    return gold(color, palette);
  }
  if (kind === 'neutral') {
    return ON_RAIL.test(path) ? hex : neutral(color, palette);
  }
  return hex;
}

function repaint(text: string, path: string, palette: Palette): string {
  if (LEAVE.test(path)) {
    return text;
  }
  if (ON_ACTION.test(path)) {
    return palette.onAction;
  }
  return text.replace(COLOR, (found, r?: string, g?: string, b?: string, alpha?: string) => {
    if (r === undefined) {
      return newColor(found.toUpperCase(), path, palette);
    }
    const [red, green, blue] = hexToRgb(
      newColor(rgbToHex([Number(r), Number(g), Number(b)]), path, palette),
    );
    return `rgba(${red}, ${green}, ${blue}, ${alpha ?? 1})`;
  });
}

function walk(
  value: unknown,
  path: string,
  change: (text: string, path: string) => string,
): unknown {
  if (typeof value === 'string') {
    return change(value, path);
  }
  if (Array.isArray(value)) {
    return value.map((item) => walk(item, path, change));
  }
  if (typeof value === 'object' && value !== null) {
    const entries = Object.entries(value).map(([key, item]) => [
      key,
      walk(item, path ? `${path}.${key}` : key, change),
    ]);
    return Object.fromEntries(entries) as unknown;
  }
  return value;
}

/**
 * How light the soft light over the page is at least. Maker's own teal and gold are 0.33 and 0.55; a
 * brand's may look darker at the same lightness, so it starts higher.
 */
const TEAL_LIGHT = 0.46;
const GOLD_LIGHT = 0.66;

/** A brand's color as light on the page. A dark one is made lighter: it must not shade the words. */
function asLight(base: string, least: number): string {
  const color = toHsl(base);
  return toHex({ ...color, l: Math.max(color.l, least) });
}

/** The colors a theme names outright, over the ones worked out from it. */
const named = ({ page, card, line, heading, action, accent }: Palette) => ({
  palette: { background: { default: page, paper: card } },
  maker: {
    surface: { page, card, overlay: card, action, selected: action },
    border: { default: line },
    ground: { pattern: { base: page } },
    scale: {
      teal: { 300: asLight(heading, TEAL_LIGHT), 700: heading },
      gold: { 400: asLight(accent, GOLD_LIGHT) },
    },
  },
});

/** Maker's theme options in the organisation's colors. Null for the standard look: nothing differs. */
export function recolor<Options extends object>(
  options: Options,
  look: BrandLook,
): (Options | object)[] | null {
  if (sameLook(look, STANDARD_LOOK)) {
    return null;
  }
  const palette = paletteOf(look);
  const painted = walk(options, '', (text, path) => repaint(text, path, palette)) as Options;
  return [painted, named(palette)];
}
