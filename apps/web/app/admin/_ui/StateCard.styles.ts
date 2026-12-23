'use client';

import { styled } from '@mui/material/styles';

const BORDER_BOX = 'border-box';

export const StateMain = styled('main')(({ theme }) => ({
  minHeight: '100dvh',
  display: 'grid',
  placeItems: 'center',
  padding: theme.maker.space.md,
  boxSizing: BORDER_BOX,
  '&:focus': { outline: 'none' },
  // Drawn inside the edge: the main fills the screen, so a ring outside it would not show.
  '&:focus-visible': {
    outline: `${theme.maker.focusRing.width}px solid ${theme.maker.border.focused}`,
    outlineOffset: -(theme.maker.focusRing.width + theme.maker.focusRing.offset),
  },
}));

export const StateRoot = styled('div')(({ theme }) => ({
  width: '100%',
  maxWidth: 520,
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr)',
  justifyItems: 'center',
  textAlign: 'center',
  gap: theme.maker.space.sm,
  padding: theme.maker.space.xl,
  boxSizing: BORDER_BOX,
  minWidth: 0,
  background: theme.maker.additive.card.surface,
  borderRadius: theme.maker.additive.card.corner,
  border: `1px solid ${theme.maker.additive.card.edge}`,
  [theme.breakpoints.down('md')]: { padding: theme.maker.space.lg },
}));

export const StateTile = styled('span')(({ theme }) => ({
  display: 'grid',
  placeItems: 'center',
  width: 48,
  height: 48,
  borderRadius: theme.maker.corner.controlLg,
  background: theme.maker.surface.inset,
  color: theme.maker.text.secondary,
}));

export const StateProduct = styled('p')(({ theme }) => ({
  ...theme.typography.eyebrow,
  margin: 0,
  color: theme.maker.text.secondary,
}));

export const StateTitle = styled('h1')(({ theme }) => ({
  ...theme.typography.sectionTitle,
  margin: 0,
  color: theme.maker.text.primary,
  textWrap: 'balance',
  overflowWrap: 'anywhere',
}));

export const StateBody = styled('p')(({ theme }) => ({
  ...theme.typography.body,
  margin: 0,
  color: theme.maker.text.secondary,
}));

export const StateActions = styled('div')(({ theme }) => ({
  display: 'flex',
  flexWrap: 'wrap',
  justifyContent: 'center',
  maxWidth: '100%',
  alignItems: 'center',
  gap: theme.maker.space.sm,
  marginTop: theme.maker.space.xs,
}));

export const Reference = styled('div')(({ theme }) => ({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: theme.maker.space.xs,
  width: '100%',
  minWidth: 0,
  padding: theme.maker.space.sm,
  boxSizing: BORDER_BOX,
  borderRadius: theme.maker.corner.controlLg,
  background: theme.maker.surface.inset,
}));

export const ReferenceLabel = styled('span')(({ theme }) => ({
  ...theme.typography.bodySm,
  color: theme.maker.text.secondary,
}));
