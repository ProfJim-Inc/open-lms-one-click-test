import { styled } from '@mui/material/styles';
import { motionDurations, motionEasings } from '../motion.tokens';
import { riseIn } from '../shared/keyframes';

/** Fades in and rises a few px on mount; static under reduced motion. */
export const RevealRoot = styled('div')({
  minWidth: 0,
  '&[data-motion="reveal"]': {
    animation: `${riseIn} ${motionDurations.emphasised}ms ${motionEasings.emphasised} both`,
  },
  '@media (prefers-reduced-motion: reduce)': {
    '&[data-motion="reveal"]': { animation: 'none' },
  },
});

/** Layout-neutral wrapper for a group of reveals. */
export const RevealGroupRoot = styled('div')({ display: 'contents' });
