import Popper from '@mui/material/Popper';
import { keyframes, styled } from '@mui/material/styles';

const ARROW = 8;
const fadeIn = keyframes({ from: { opacity: 0 } });

export const TooltipPopper = styled(Popper)(({ theme }) => ({
  zIndex: theme.zIndex.tooltip,
  '& [data-tooltip-arrow]': { background: 'inherit' },
  '&[data-popper-placement^="bottom"] [data-tooltip-arrow]': { top: -ARROW / 2 },
  '&[data-popper-placement^="top"] [data-tooltip-arrow]': { bottom: -ARROW / 2 },
}));

// v14 `.maker-tooltip`: teal-700 bubble, paper text, 10px corners, 13px type, 240px wide at most.
export const TooltipBubble = styled('div')(({ theme }) => {
  const { scale, text, corner, space, motion, additive } = theme.maker;
  return {
    ...theme.typography.caption,
    position: 'relative',
    maxWidth: additive.overlay.tooltipMaxWidth,
    padding: `${space.xxs}px ${space.xs}px`,
    borderRadius: corner.tooltip,
    background: scale.teal['700'],
    color: text.onAction,
    overflowWrap: 'anywhere',
    animation: `${fadeIn} ${motion.duration.quick}ms ${motion.easing.standard}`,
    '&[data-motion="reduced"]': { animation: 'none' },
  };
});

// Popper moves this box along the edge with an inline transform, so the rotation sits on ::before.
export const TooltipArrow = styled('span')({
  position: 'absolute',
  width: ARROW,
  height: ARROW,
  background: 'inherit',
  '&::before': {
    content: '""',
    position: 'absolute',
    inset: 0,
    background: 'inherit',
    transform: 'rotate(45deg)',
  },
});
