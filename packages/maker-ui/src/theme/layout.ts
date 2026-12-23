import type {
  BreakpointsOptions,
  Shadows,
  ShapeOptions,
  TransitionsOptions,
} from '@mui/material/styles';
import type { MakerAdditiveTokens, MakerTokens } from './tokens';

type ShadowKey = keyof MakerTokens['shadows'];

// Highest MUI elevation each warm shadow covers (MUI menus use 8, dialogs 24).
const ELEVATION_BANDS: ReadonlyArray<readonly [number, ShadowKey]> = [
  [2, 'soft'],
  [7, 'raised'],
  [24, 'overlay'],
];

const MUI_SHADOW_LEVELS = 25;

function shadowFor(t: MakerTokens, level: number): string {
  const band = ELEVATION_BANDS.find(([max]) => level <= max);
  return band ? t.shadows[band[1]] : t.shadows.overlay;
}

/** Fills MUI's 25 elevation levels from the warm Maker shadow set. */
export function makerShadows(t: MakerTokens): Shadows {
  const levels = Array.from({ length: MUI_SHADOW_LEVELS }, (_, level) =>
    level === 0 ? 'none' : shadowFor(t, level),
  );
  return levels as Shadows;
}

export function makerShape(t: MakerTokens): ShapeOptions {
  return { borderRadius: t.corner.default };
}

/** The 4px base unit; the Maker scale 4/8/12/16/24/32 is spacing(1/2/3/4/6/8). */
export function makerSpacing(t: MakerTokens): number {
  return t.space.xxs;
}

export function makerBreakpoints(additive: MakerAdditiveTokens): BreakpointsOptions {
  return { values: { ...additive.breakpoints } };
}

export function makerTransitions(t: MakerTokens): TransitionsOptions {
  const { duration, easing } = t.motion;
  return {
    duration: {
      shortest: duration.quick,
      shorter: duration.quick,
      short: duration.quick,
      standard: duration.open,
      complex: duration.reveal,
      enteringScreen: duration.open,
      leavingScreen: duration.quick,
    },
    easing: {
      easeInOut: easing.standard,
      easeOut: easing.standard,
      easeIn: easing.standard,
      sharp: easing.standard,
    },
  };
}
