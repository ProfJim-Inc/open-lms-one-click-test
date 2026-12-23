import { keyframes, styled } from '@mui/material/styles';

const popIn = keyframes({ from: { opacity: 0, transform: 'translateY(-4px)' } });

// v14 `.pop`: overlay paper, hairline edge, overlay corner and shadow; clamped to the viewport.
export const PopoverPanel = styled('div')(({ theme }) => {
  const { surface, border, corner, shadows, motion } = theme.maker;
  return {
    boxSizing: 'border-box',
    maxWidth: 'calc(100vw - 16px)',
    maxHeight: 'calc(100dvh - 16px)',
    overflow: 'auto',
    background: surface.overlay,
    border: `1px solid ${border.default}`,
    borderRadius: corner.overlay,
    boxShadow: shadows.overlay,
    outline: 'none',
    animation: `${popIn} ${motion.duration.quick}ms ${motion.easing.standard}`,
    '&[data-still="true"]': { animation: 'none' },
    '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
  };
});
