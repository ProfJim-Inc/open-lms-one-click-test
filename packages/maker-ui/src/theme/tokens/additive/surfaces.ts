import json from '../maker-tokens.json';

const { teal, paper } = json;

// Small surface fills the Maker JSON lacks (v14 stat tint, skeleton shimmer, swatch edge).
export const statTint = {
  lilac: { bg: '#EEE8F6', fg: '#4F3F7A' },
} as const;

// A soft band, one step above the muted fill, so the sweep glows rather than flashes.
export const skeleton = { highlight: '#EEE8DD' } as const;

export const swatch = { edge: 'rgba(26, 29, 28, 0.12)' } as const;

// v14 `.cp-area .th` / `.cp-hue .th`: white colour-picker thumbs with a dark hairline and a soft drop.
export const colourThumb = {
  fill: paper.white,
  shade: '0 0 0 1px rgba(0, 0, 0, 0.25), 0 1px 3px rgba(0, 0, 0, 0.3)',
  hue: '0 0 0 1px rgba(0, 0, 0, 0.2), 0 1px 3px rgba(0, 0, 0, 0.3)',
} as const;

// Field hover edge (stone 600): the fill-to-fill-hover step alone is too faint to see on paper.
export const fieldHover = { edge: '#6B6457' } as const;

// A list filter that is set (v14 `.sel.on`, `.msel.on`): teal wash, teal text and a teal edge.
// Inline notices (v14 `.msg`): a tinted panel with a 3px bar and icon in the tone's ink.
export const notice = {
  info: { bg: teal['50'], bar: teal['600'] },
  warning: { bg: '#F9EFD8', bar: '#7E5F2C' },
  neutral: { bg: '#F2EBDD', bar: '#3D4644' },
} as const;

export const filterActive = { bg: teal['50'], fg: teal['700'], edge: teal['600'] } as const;
