import { keyframes } from '@emotion/react';

/** Share of each cycle the sheen spends travelling; the rest is a pause before the next pass. */
export const SHIMMER_TRAVEL = 0.72;

// Soft falloff: the fill eases into the highlight through two in-between shades, so the sheen has
// no hard edges. Pairs are [highlight share, gradient stop %], mirrored around the 50% peak.
const FALLOFF: ReadonlyArray<readonly [number, number]> = [
  [0, 30],
  [35, 40],
  [75, 46],
  [100, 50],
];

const shade = (fill: string, band: string, share: number): string =>
  share === 0 ? fill : `color-mix(in srgb, ${band} ${share}%, ${fill})`;

/** The sheen gradient: a wide, soft highlight that floats over the muted fill. */
export function shimmerGradient(fill: string, band: string): string {
  const rising = FALLOFF.map(([share, at]) => `${shade(fill, band, share)} ${at}%`);
  const falling = FALLOFF.slice(0, -1)
    .reverse()
    .map(([share, at]) => `${shade(fill, band, share)} ${100 - at}%`);
  return `linear-gradient(100deg, ${fill} 0%, ${[...rising, ...falling].join(', ')}, ${fill} 100%)`;
}

const travelPct = `${Math.round(SHIMMER_TRAVEL * 100)}%`;

// A 200% image under fixed attachment: the sheen crosses the viewport from -25% to 125%, then rests.
export const sheenTravel = keyframes`
  0% { background-position: 125% 0; }
  ${travelPct}, 100% { background-position: -25% 0; }
`;
