'use client';

import { styled } from '@mui/material/styles';
import { Card } from '../../../_ui/parts';

export const Body = styled(Card)(({ theme }) => ({
  display: 'grid',
  gap: theme.maker.space.md,
  minWidth: 0,
  padding: theme.maker.space.lg,
  [theme.breakpoints.down('sm')]: { padding: theme.maker.space.md },
}));

export const Title = styled('h2')(({ theme }) => ({
  ...theme.typography.sectionHeader,
  margin: 0,
  color: theme.maker.text.primary,
  '&:focus': { outline: 'none' },
}));

export const FileName = styled('p')(({ theme }) => ({
  ...theme.typography.cardTitle,
  margin: 0,
  minWidth: 0,
  overflowWrap: 'anywhere',
  color: theme.maker.text.primary,
}));

export const Soft = styled('p')(({ theme }) => ({
  ...theme.typography.bodySm,
  margin: 0,
  color: theme.maker.text.secondary,
}));

export const Figures = styled('div')(({ theme }) => ({
  ...theme.typography.bodySm,
  display: 'flex',
  flexWrap: 'wrap',
  justifyContent: 'space-between',
  gap: `${theme.maker.space.xxs}px ${theme.maker.space.md}px`,
  fontVariantNumeric: 'tabular-nums',
  color: theme.maker.text.secondary,
}));

export const Bar = styled('div')(({ theme }) => ({
  height: 10,
  overflow: 'hidden',
  borderRadius: theme.maker.corner.pill,
  background: theme.maker.additive.designColour.paper500,
  // The track's own colour is close to the card's; the edge shows how much is still to go.
  border: `1px solid ${theme.maker.border.input}`,
  '& > span': {
    display: 'block',
    height: '100%',
    borderRadius: 'inherit',
    background: theme.maker.scale.teal['600'],
    transition: 'width 200ms linear',
    '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
  },
  '&[data-still="true"] > span': { background: theme.maker.scale.stone['500'] },
}));

export const Buttons = styled('div')(({ theme }) => ({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: theme.maker.space.sm,
  '& > button': { minHeight: 44 },
  [theme.breakpoints.down('sm')]: { '& > button': { flex: '1 1 auto', minHeight: 48 } },
}));
