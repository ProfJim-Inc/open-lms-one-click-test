import { useTheme } from '@mui/material/styles';
import { useMotionReduced } from '../../../motion/shared/MotionPreference';
import { usePresence } from '../../internal';
import type { PresenceState } from '../../internal';

export interface OverlayMotion {
  state: PresenceState;
  /** `data-motion` value: "reduced" turns enter and exit animation off. */
  motion: 'reduced' | undefined;
}

/** Presence of an overlay with the Maker open timing, instant under reduced motion. */
export function useOverlayMotion(open: boolean): OverlayMotion {
  const theme = useTheme();
  const reduced = useMotionReduced();
  const state = usePresence(open, reduced ? 0 : theme.maker.motion.duration.open);
  return { state, motion: reduced ? 'reduced' : undefined };
}
