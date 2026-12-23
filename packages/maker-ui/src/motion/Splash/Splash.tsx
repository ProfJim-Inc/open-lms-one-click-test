import type { CSSProperties, JSX } from 'react';
import { splash } from '../../theme/tokens/additive/splash';
import { NEUTRAL_SPLASH_MARK, SPLASH_ORBITS, SPLASH_RINGS } from './splash.data';
import type { SplashMarkArt } from './splash.data';
import {
  SplashDot,
  SplashGlow,
  SplashMark,
  SplashOrbit,
  SplashPing,
  SplashRing,
  SplashRoot,
  SplashStage,
} from './Splash.styles';

export type { SplashMarkArt, SplashMarkPath } from './splash.data';

export interface SplashProps {
  /** What is loading, for screen readers ("Loading the admin"). */
  label: string;
  /** Wait this long before fading in, so a fast load never flashes it. Default 200. */
  showDelayMs?: number;
  /** The page's ground image URL (the AppShell `ground`), so the splash sits on the same page. */
  ground?: string;
  /** The brand mark to draw. Defaults to a neutral plate and disc. */
  mark?: SplashMarkArt;
}

// Each shape starts drawing 0.2s after the last; the plate starts at once.
const drawDelay = (step: number) => (step === 0 ? 0 : 0.15 + step * 0.2);

function Rings() {
  return SPLASH_RINGS.map((ring) => (
    <SplashRing
      key={ring.size}
      data-splash="ring"
      viewBox={`0 0 ${ring.size} ${ring.size}`}
      size={ring.size}
      dash={ring.dash}
      spinS={ring.spin}
      reverse={ring.reverse}
    >
      <circle cx={ring.size / 2} cy={ring.size / 2} r={ring.size / 2 - 1} />
    </SplashRing>
  ));
}

function Orbits() {
  return SPLASH_ORBITS.map((orbit, index) => (
    <SplashOrbit key={orbit.radius} data-splash="orbit" spinS={orbit.spin} reverse={orbit.reverse}>
      <SplashDot radius={orbit.radius} size={orbit.size} colour={splash.orbit[index] ?? ''} />
    </SplashOrbit>
  ));
}

function Mark({ art }: { art: SplashMarkArt }) {
  return (
    <SplashMark data-splash="mark" viewBox={art.viewBox}>
      {art.paths.map((path, step) => (
        <path
          key={path.key}
          data-step={step}
          d={path.d}
          fill={path.fill}
          stroke={path.fill}
          pathLength={1}
          style={{ '--draw-delay': `${drawDelay(step)}s` } as CSSProperties}
        />
      ))}
    </SplashMark>
  );
}

/** The boot loader: the given brand mark draws itself inside slow rings. */
export function Splash({
  label,
  showDelayMs = 200,
  ground,
  mark = NEUTRAL_SPLASH_MARK,
}: SplashProps): JSX.Element {
  const vars = {
    '--splash-delay': `${showDelayMs}ms`,
    ...(ground ? { '--maker-ground-image': `url("${ground}")` } : {}),
  } as CSSProperties;
  return (
    <SplashRoot role="status" aria-label={label} style={vars}>
      <SplashStage data-splash="stage" aria-hidden="true">
        <SplashGlow />
        <Rings />
        <Orbits />
        <SplashPing />
        <Mark art={mark} />
      </SplashStage>
    </SplashRoot>
  );
}
