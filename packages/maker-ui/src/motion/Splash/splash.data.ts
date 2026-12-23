import { splash } from '../../theme/tokens/additive/splash';

/** One shape of a splash mark; shapes draw in array order. */
export interface SplashMarkPath {
  key: string;
  fill: string;
  d: string;
}

/** The brand mark a `Splash` draws: SVG paths in draw order, plate first, in `viewBox`. */
export interface SplashMarkArt {
  viewBox: string;
  paths: readonly SplashMarkPath[];
}

// A brand-free placeholder: a rounded plate and a disc, so apps pass their own mark.
export const NEUTRAL_SPLASH_MARK: SplashMarkArt = {
  viewBox: '0 0 351 351',
  paths: [
    {
      key: 'plate',
      fill: splash.mark.plate,
      d: 'M24 0H327A24 24 0 0 1 351 24V327A24 24 0 0 1 327 351H24A24 24 0 0 1 0 327V24A24 24 0 0 1 24 0Z',
    },
    {
      key: 'disc',
      fill: splash.mark.teal,
      d: 'M175.5 85.5A90 90 0 1 1 175.5 265.5A90 90 0 1 1 175.5 85.5Z',
    },
  ],
};

export const SPLASH_RINGS = [
  { size: 320, dash: '1 6', spin: 20, reverse: false },
  { size: 248, dash: '2 8', spin: 28, reverse: true },
  { size: 184, dash: '1 4', spin: 36, reverse: false },
] as const;

export const SPLASH_ORBITS = [
  { radius: 78, size: 6, spin: 14, reverse: false },
  { radius: 110, size: 5, spin: 20, reverse: true },
  { radius: 142, size: 4, spin: 36, reverse: false },
] as const;
