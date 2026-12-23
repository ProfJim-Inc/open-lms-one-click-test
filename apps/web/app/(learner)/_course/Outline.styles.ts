'use client';

import { keyframes, styled, type Theme } from '@mui/material/styles';
import { ShellLink } from '../../admin/_ui/parts';

// Wide enough for the list beside the player: a big screen, or a phone on its side.
export const SIDE_BY_SIDE =
  '@media (min-width: 1000px), (min-width: 700px) and (max-height: 499.95px)';

const FADE = 40;
const goesOn = keyframes({ from: { maskSize: '100% 100%' } });

export const Split = styled('div')(({ theme }) => ({
  display: 'grid',
  gap: theme.maker.space.lg,
  minWidth: 0,
  [SIDE_BY_SIDE]: {
    // The same boxes with and without a list, so a playing video is never drawn again.
    '&:has(> nav)': {
      gridTemplateColumns: 'minmax(0, 1fr) clamp(224px, 28%, 320px)',
      alignItems: 'start',
    },
  },
}));

export const Column = styled('div')(({ theme }) => ({
  display: 'grid',
  gap: theme.maker.space.md,
  minWidth: 0,
}));

export const Panel = styled('nav')(({ theme }) => ({
  boxSizing: 'border-box',
  minWidth: 0,
  padding: theme.maker.space.sm,
  borderRadius: theme.maker.corner.container,
  background: theme.maker.surface.inset,
  // Beside the player it stays in view and scrolls by itself: a course can hold 200 items.
  [SIDE_BY_SIDE]: {
    position: 'sticky',
    top: theme.maker.space.md,
    maxHeight: `calc(100svh - ${theme.maker.space.md * 2}px)`,
    overflowY: 'auto',
    overscrollBehavior: 'contain',
    // Fades at the bottom while it goes on below; a short list, or the end of one, does not.
    scrollPaddingBottom: FADE,
    maskImage: `linear-gradient(black calc(100% - ${FADE}px), transparent)`,
    maskRepeat: 'no-repeat',
    maskSize: `100% calc(100% + ${FADE}px)`,
    animation: `${goesOn} linear both`,
    animationTimeline: 'scroll(self)',
    animationRange: `calc(100% - ${FADE}px) 100%`,
  },
}));

export const Head = styled('div')(({ theme }) => ({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'baseline',
  justifyContent: 'space-between',
  gap: `0 ${theme.maker.space.sm}px`,
  padding: theme.maker.space.xs,
  color: theme.maker.text.primary,
  '& h2': { ...theme.typography.sectionTitle, margin: 0 },
  '& p': { ...theme.typography.label, margin: 0, fontVariantNumeric: 'tabular-nums' },
}));

export const ModuleTitle = styled('h3')(({ theme }) => ({
  ...theme.typography.label,
  margin: 0,
  color: theme.maker.text.primary,
  overflowWrap: 'anywhere',
  '& > span': { display: 'block', padding: theme.maker.space.xs },
  '& button': {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: theme.maker.space.xs,
    width: '100%',
    minHeight: 48,
    padding: theme.maker.space.xs,
    font: 'inherit',
    color: 'inherit',
    textAlign: 'start',
    cursor: 'pointer',
    background: 'none',
    border: 0,
    borderRadius: theme.maker.corner.controlSm,
  },
  '& button:hover': { background: theme.maker.surface.tertiaryHover },
  '& button:focus-visible': {
    outline: `2px solid ${theme.maker.border.focused}`,
    outlineOffset: -2,
  },
  '& small': {
    ...theme.typography.caption,
    display: 'block',
    color: theme.maker.text.secondary,
  },
  '& svg': { flex: 'none' },
  '& [aria-expanded="true"] svg': { rotate: '180deg' },
}));

export const Items = styled('ul')(({ theme }) => ({
  display: 'grid',
  gap: theme.maker.space.xxs,
  margin: 0,
  padding: 0,
  listStyle: 'none',
  '&[hidden]': { display: 'none' },
}));

const rowBox = (theme: Theme) => ({
  boxSizing: 'border-box' as const,
  display: 'flex',
  alignItems: 'center',
  gap: theme.maker.space.sm,
  minHeight: 56,
  padding: theme.maker.space.xs,
});

/** The room of a row that is not a link yet, while the page loads. */
export const RowBox = styled('div')(({ theme }) => rowBox(theme));

export const Row = styled(ShellLink)(({ theme }) => ({
  ...rowBox(theme),
  color: theme.maker.text.primary,
  textDecoration: 'none',
  borderRadius: theme.maker.corner.controlSm,
  '&:hover': { background: theme.maker.surface.tertiaryHover },
  '&[aria-current]': {
    background: theme.maker.surface.muted,
    boxShadow: `inset 0 0 0 2px ${theme.maker.border.bold}`,
  },
  '&:focus-visible': { outline: `2px solid ${theme.maker.border.focused}`, outlineOffset: 2 },
}));

export const Words = styled('span')(({ theme }) => ({
  flex: 1,
  minWidth: 0,
  overflowWrap: 'anywhere',
  '& b': { ...theme.typography.body, display: 'block', fontWeight: 500 },
  '& small': {
    ...theme.typography.caption,
    display: 'block',
    color: theme.maker.text.secondary,
  },
}));

export const Badge = styled('span')(({ theme }) => ({
  ...theme.typography.caption,
  display: 'grid',
  flex: 'none',
  placeItems: 'center',
  width: 28,
  height: 28,
  borderRadius: '50%',
  color: theme.maker.text.primary,
  border: `1px solid ${theme.maker.border.default}`,
  fontVariantNumeric: 'tabular-nums',
  '&[data-done="true"]': {
    color: theme.maker.text.onAction,
    background: theme.maker.surface.action,
    borderColor: theme.maker.surface.action,
  },
}));

export const Now = styled('span')(({ theme }) => ({
  ...theme.typography.label,
  flex: 'none',
  color: theme.maker.text.primary,
}));
