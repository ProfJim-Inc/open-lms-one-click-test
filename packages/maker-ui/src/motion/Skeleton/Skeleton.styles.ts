import { styled } from '@mui/material/styles';
import { motionDurations, motionEasings } from '../motion.tokens';
import { sheenTravel, shimmerGradient } from './shimmer';

/** One skeleton block: a single gradient, only its background-position animates. */
export const SkeletonBlock = styled('span')(({ theme }) => {
  const fill = theme.maker.surface.muted;
  const band = theme.maker.additive.skeleton.highlight;
  return {
    display: 'block',
    flex: 'none',
    maxWidth: '100%',
    backgroundColor: fill,
    '&[data-motion="shimmer"]': {
      backgroundImage: shimmerGradient(fill, band),
      backgroundSize: '200% 100%',
      // Fixed attachment paints all blocks from one viewport-wide gradient: one band, in sync.
      backgroundAttachment: 'fixed',
      animation: `${sheenTravel} ${motionDurations.shimmer}ms ${motionEasings.shimmer} infinite`,
    },
    '@media (prefers-reduced-motion: reduce)': {
      '&[data-motion="shimmer"]': { animation: 'none', backgroundImage: 'none' },
    },
  };
});

/** Stack for the lines of a text skeleton. */
export const SkeletonLines = styled('span')(({ theme }) => ({
  display: 'grid',
  gap: theme.spacing(2),
  width: '100%',
}));
