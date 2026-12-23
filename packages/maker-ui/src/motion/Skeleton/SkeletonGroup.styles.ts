import { styled } from '@mui/material/styles';
import { motionDurations, motionEasings } from '../motion.tokens';
import { fadeIn } from '../shared/keyframes';

// `fill`: a one-cell grid, so a stretched height reaches the content and it stretches too.
const FILL = {
  '&[data-fill="true"]': { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)' },
} as const;

export const GroupRoot = styled('div')({ position: 'relative', minWidth: 0, ...FILL });

/** Loaded content; fades in place over its skeleton's shape (a rise would overflow a scroller). */
export const GroupContent = styled('div')({
  ...FILL,
  '&[data-motion="reveal"]': {
    animation: `${fadeIn} ${motionDurations.emphasised}ms ${motionEasings.emphasised} both`,
  },
  '@media (prefers-reduced-motion: reduce)': {
    '&[data-motion="reveal"]': { animation: 'none' },
  },
});

/** Skeleton layer; hidden but sized while waiting, and gone in the frame the content arrives. */
export const GroupSkeleton = styled('div')({
  ...FILL,
  '&[data-phase="waiting"]': { visibility: 'hidden' },
});
