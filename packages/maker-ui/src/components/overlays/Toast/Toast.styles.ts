import { keyframes, styled } from '@mui/material/styles';
import { focusRing, resetButton } from '../../internal';

const rise = keyframes({ from: { opacity: 0, transform: 'translateY(8px)' } });

// v14 `.flags`: fixed bottom corner, 8px gap; `--maker-toast-inset` from the side; full width on phones.
export const ToastStack = styled('div')(({ theme }) => {
  const { space } = theme.maker;
  return {
    position: 'fixed',
    bottom: space.lg,
    zIndex: theme.zIndex.snackbar,
    display: 'grid',
    gap: space.xs,
    justifyItems: 'start',
    '&[data-placement="bottom-start"]': { insetInlineStart: 'var(--maker-toast-inset)' },
    '&[data-placement="bottom-end"]': {
      insetInlineEnd: 'var(--maker-toast-inset)',
      justifyItems: 'end',
    },
    [theme.breakpoints.down('sm')]: {
      '&[data-placement]': { insetInline: space.md },
      bottom: `max(${space.md}px, env(safe-area-inset-bottom, 0px))`,
    },
  };
});

export const ToastRegion = styled('div')(({ theme }) => ({
  display: 'grid',
  gap: theme.maker.space.xs,
  justifyItems: 'inherit',
}));

// v14 `.flag`: teal-800, paper text, 12px corners, 12/16 padding, overlay shadow, rise in.
export const ToastCard = styled('div')(({ theme }) => {
  const { surface, text, corner, space, shadows, status, motion, additive } = theme.maker;
  return {
    ...theme.typography.bodySm,
    boxSizing: 'border-box',
    display: 'flex',
    alignItems: 'center',
    gap: space.xs + 2,
    maxWidth: `min(${additive.overlay.toastMaxWidth}px, 100%)`,
    padding: `${space.sm}px ${space.xs}px ${space.sm}px ${space.md}px`,
    borderRadius: corner.overlay,
    background: surface.inverse,
    color: text.onAction,
    boxShadow: shadows.overlay,
    animation: `${rise} ${motion.duration.open}ms ${motion.easing.standard}`,
    '&[data-motion="reduced"]': { animation: 'none' },
    '& > svg': { flex: 'none', color: status.success.onDark },
    '&[data-tone="error"] > svg': { color: status.error.onDark },
  };
});

export const ToastMessage = styled('span')({ flex: 1, minWidth: 0, overflowWrap: 'anywhere' });

// v14 `.flag-act`: underlined 500 text on the dark fill, paper focus ring.
export const ToastActionButton = styled('button')(({ theme }) => ({
  ...resetButton,
  ...theme.typography.label,
  flex: 'none',
  textDecoration: 'underline',
  textUnderlineOffset: 3,
  whiteSpace: 'nowrap',
  borderRadius: 4,
  '&:focus-visible': { ...focusRing(theme), outlineColor: theme.maker.border.focusedOnDark },
}));

export const ToastClose = styled('button')(({ theme }) => {
  const size = theme.maker.controlHeight.xs + theme.maker.space.xxs;
  return {
    ...resetButton,
    flex: 'none',
    display: 'grid',
    placeItems: 'center',
    width: size,
    height: size,
    borderRadius: theme.maker.corner.default,
    color: 'inherit',
    '&:hover': { background: theme.maker.border.onDark },
    '&:focus-visible': { ...focusRing(theme), outlineColor: theme.maker.border.focusedOnDark },
  };
});
