import type { Theme } from '@mui/material/styles';

export type ExampleArtTone = 'teal' | 'gold' | 'stone';

function stops(theme: Theme, tone: ExampleArtTone): readonly [string, string] {
  const { teal, gold, stone, paper } = theme.maker.scale;
  if (tone === 'gold') {
    return [gold['300'], gold['700']];
  }
  if (tone === 'stone') {
    return [paper['400'], stone['500']];
  }
  return [teal['200'], teal['700']];
}

/** A token-coloured gradient picture for examples, so the package ships no photos. */
export function exampleArt(theme: Theme, tone: ExampleArtTone = 'teal'): string {
  const [from, to] = stops(theme, tone);
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 100">` +
    `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">` +
    `<stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/>` +
    `</linearGradient></defs><rect width="160" height="100" fill="url(#g)"/>` +
    `<circle cx="112" cy="38" r="18" fill="${theme.maker.scale.paper['50']}" opacity="0.5"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
