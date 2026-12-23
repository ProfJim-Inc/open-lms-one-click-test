import { styled } from '@mui/material/styles';

// Maker RouteLoader size; trickle motion as GitHub / NProgress: fast start, slowing toward 92%.
// Transitions (from @starting-style on mount) let the finish run on from wherever the bar is.
const HEIGHT = 4;
const TRICKLE = 'transform 12s cubic-bezier(0.1, 0.75, 0.25, 1)';
const FINISH_MS = 160;

export const ProgressRoot = styled('div')(({ theme }) => ({
  position: 'fixed',
  top: 0,
  left: 0,
  right: 0,
  height: HEIGHT,
  zIndex: theme.zIndex.modal + 10,
  overflow: 'hidden',
  pointerEvents: 'none',
  opacity: 1,
  transition: 'opacity 200ms ease',
  '@starting-style': { opacity: 0 },
  // On arrival the run finishes first, then the bar fades.
  '&[data-presence="leaving"]': {
    opacity: 0,
    transition: `opacity 150ms ease ${FINISH_MS}ms`,
  },
}));

export const ProgressRun = styled('div')(({ theme }) => {
  const { teal } = theme.maker.scale;
  return {
    height: '100%',
    transformOrigin: 'left center',
    borderRadius: '0 999px 999px 0',
    background: `linear-gradient(90deg, ${teal['600']} 0%, ${teal['300']} 70%, ${teal['200']} 100%)`,
    transform: 'scaleX(0.92)',
    transition: TRICKLE,
    '@starting-style': { transform: 'scaleX(0.08)' },
    '[data-presence="leaving"] > &': {
      transform: 'scaleX(1)',
      transition: `transform ${FINISH_MS}ms ease-out`,
    },
    '@media (prefers-reduced-motion: reduce)': { transition: 'none', transform: 'scaleX(0.6)' },
  };
});
