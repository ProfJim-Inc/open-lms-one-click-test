'use client';

import { styled } from '@mui/material/styles';

const WIDE = '16 / 9';

/**
 * As wide as the page allows, but never taller than what shows of the screen: a phone on its side
 * is short, and the theme's frame may cover a part of it.
 */
const fitsScreen = (gap: number) => ({
  boxSizing: 'border-box' as const,
  width: '100%',
  maxWidth: `calc((100svh - ${gap * 2}px - var(--covered-bottom, 0px)) * ${WIDE})`,
  marginInline: 'auto',
  aspectRatio: WIDE,
});

export const Stage = styled('div')(({ theme }) => ({
  display: 'grid',
  gap: theme.maker.space.md,
  minWidth: 0,
  // An empty line for news about saving takes no room, nor the gap above it.
  '& > p:empty': { minHeight: 0, marginTop: -theme.maker.space.md },
}));

// The browser's own player and controls; the page adds nothing on top of it.
export const Video = styled('video')(({ theme }) => ({
  display: 'block',
  ...fitsScreen(theme.maker.space.md),
  scrollMarginBlock: theme.maker.space.md,
  borderRadius: theme.maker.corner.container,
  background: theme.maker.scale.ink['900'],
  '&[hidden]': { display: 'none' },
  '&:focus-visible': { outline: `2px solid ${theme.maker.border.focused}`, outlineOffset: 2 },
}));

export const CoverBox = styled('div')(({ theme }) => ({
  display: 'grid',
  placeItems: 'center',
  ...fitsScreen(theme.maker.space.md),
  padding: theme.maker.space.md,
  borderRadius: theme.maker.corner.controlLg,
  background: theme.maker.surface.inset,
  border: `1px solid ${theme.maker.border.default}`,
}));

export const NewTabLink = styled('a')(({ theme }) => ({
  ...theme.typography.buttonMd,
  display: 'inline-flex',
  alignItems: 'center',
  minHeight: 44,
  color: theme.maker.border.focused,
  textDecoration: 'underline',
  textUnderlineOffset: 3,
  borderRadius: theme.maker.corner.controlSm,
  '&:focus-visible': { outline: `2px solid ${theme.maker.border.focused}`, outlineOffset: 2 },
}));

export const FocusRoot = styled('div')({ '&:focus': { outline: 'none' } });
