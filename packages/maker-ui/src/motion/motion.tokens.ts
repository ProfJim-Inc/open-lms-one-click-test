import { makerAdditiveTokens, makerTokens } from '../theme/tokens';

const base = makerTokens.motion;
const extra = makerAdditiveTokens.motionExtras;

/** Named motion durations in ms, from maker-tokens.json plus the v14 shimmer cycle. */
export const motionDurations = {
  instant: 0,
  quick: base.duration.quick,
  standard: base.duration.open,
  emphasised: base.duration.reveal,
  shimmer: extra.duration.shimmer,
} as const;

/** Named easing curves; `standard` is the Maker curve, the rest come from v14. */
export const motionEasings = {
  standard: base.easing.standard,
  emphasised: extra.easing.emphasised,
  decelerate: extra.easing.decelerate,
  shimmer: extra.easing.shimmer,
} as const;

/** Delay between siblings in a staggered reveal, in ms. */
export const motionStagger = extra.stagger;

/** Distance a revealed element rises, in px. */
export const motionRise = extra.rise;

export type MotionDuration = keyof typeof motionDurations;
export type MotionEasing = keyof typeof motionEasings;

/** `250ms` style CSS time for a named duration. */
export function motionMs(name: MotionDuration): string {
  return `${motionDurations[name]}ms`;
}
