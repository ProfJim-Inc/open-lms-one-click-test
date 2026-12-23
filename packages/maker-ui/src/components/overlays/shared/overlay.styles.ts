import type { CSSObject as KeyframePose } from '@emotion/react';
import { keyframes, styled } from '@mui/material/styles';
import type { CSSObject, Theme } from '@mui/material/styles';
import { focusRing } from '../../internal';

/** Enter and exit animation from a hidden pose; exit plays while `data-state="closing"`. */
export function overlayMotion(theme: Theme, hidden: KeyframePose): CSSObject {
  const enter = keyframes({ from: hidden });
  const exit = keyframes({ to: hidden });
  const { duration, easing } = theme.maker.motion;
  const timing = `${duration.open}ms ${easing.standard}`;
  return {
    animation: `${enter} ${timing}`,
    '[data-state="closing"] > &, &[data-state="closing"]': {
      animation: `${exit} ${timing} forwards`,
      pointerEvents: 'none',
    },
    '[data-motion="reduced"] > &, &[data-motion="reduced"]': { animation: 'none' },
  };
}

/** Full-viewport layer holding the scrim and a panel. */
export const OverlayRoot = styled('div')(({ theme }) => ({
  position: 'fixed',
  inset: 0,
  zIndex: theme.zIndex.modal,
  display: 'grid',
}));

/** v14 `.scrim` / `dialog::backdrop`: dims the page; clicking it asks to close. */
export const Scrim = styled('div')(({ theme }) => ({
  position: 'absolute',
  inset: 0,
  background: theme.maker.surface.scrim,
  ...overlayMotion(theme, { opacity: 0 }),
}));

/** Panel surface: v14 paper-50 fill and overlay shadow. */
export function panelSurface(theme: Theme): CSSObject {
  return {
    position: 'relative',
    boxSizing: 'border-box',
    display: 'grid',
    gridTemplateRows: 'auto minmax(0, 1fr) auto',
    background: theme.maker.surface.overlay,
    color: theme.maker.text.primary,
    boxShadow: theme.maker.shadows.overlay,
    outline: 'none',
  };
}

export const OverlayHead = styled('div')(({ theme }) => ({
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'flex-start',
  gap: theme.maker.space.sm,
  minWidth: 0,
}));

export const OverlayHeading = styled('div')(({ theme }) => ({
  display: 'grid',
  gap: theme.maker.space.xs,
  flex: '1 1 auto',
  minWidth: 0,
}));

// Controls beside the close button (a version picker), centred on the header row.
export const OverlayHeadActions = styled('div')(({ theme }) => ({
  display: 'flex',
  alignItems: 'center',
  alignSelf: 'center',
  gap: theme.maker.space.xs,
  flex: 'none',
}));

export const OverlayEyebrow = styled('p')(({ theme }) => ({
  ...theme.typography.eyebrow,
  margin: 0,
  color: theme.maker.text.secondary,
}));

export const OverlayTitle = styled('h2')(({ theme }) => ({
  ...theme.typography.sectionTitle,
  margin: 0,
  overflowWrap: 'anywhere',
}));

export const OverlayDescription = styled('p')(({ theme }) => ({
  ...theme.typography.bodySm,
  margin: 0,
  color: theme.maker.text.secondary,
}));

// Negative margin keeps the body's focus rings inside its scroll box (v14 `.pm-dialog-body`).
export const OverlayBody = styled('div')(({ theme }) => ({
  ...theme.typography.bodySm,
  display: 'grid',
  alignContent: 'start',
  gap: theme.maker.space.md,
  minHeight: 0,
  overflow: 'auto',
  overscrollBehavior: 'contain',
  margin: -theme.maker.space.xxs,
  padding: theme.maker.space.xxs,
  // A scrolling body takes focus (keyboard scrolling); the ring sits inside its edge.
  '&:focus-visible': { ...focusRing(theme), outlineOffset: -2 },
}));

export const OverlayFoot = styled('div')(({ theme }) => ({
  display: 'flex',
  flexWrap: 'wrap',
  justifyContent: 'flex-end',
  gap: theme.maker.space.xs + 2,
}));
