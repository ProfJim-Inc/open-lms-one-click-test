'use client';

import { styled } from '@mui/material/styles';
import { Card } from '../../admin/_ui/parts';

export const Description = styled('p')(({ theme }) => ({
  ...theme.typography.body,
  margin: 0,
  maxWidth: '70ch',
  color: theme.maker.text.primary,
  whiteSpace: 'pre-line',
  overflowWrap: 'anywhere',
}));

export const Panel = styled(Card)(({ theme }) => ({
  display: 'grid',
  gap: theme.maker.space.md,
  padding: theme.maker.space.lg,
  [theme.breakpoints.down('sm')]: { padding: theme.maker.space.md },
}));

export const PanelTitle = styled('h2')(({ theme }) => ({
  ...theme.typography.sectionTitle,
  margin: 0,
  color: theme.maker.text.primary,
}));

export const Lines = styled('div')(({ theme }) => ({
  ...theme.typography.body,
  display: 'grid',
  gap: theme.maker.space.xs,
  color: theme.maker.text.secondary,
  overflowWrap: 'anywhere',
  '& p': { margin: 0 },
}));

export const Actions = styled('div')(({ theme }) => ({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: theme.maker.space.sm,
  '& form': { display: 'contents' },
}));

export const Quiet = styled('p')(({ theme }) => ({
  ...theme.typography.bodySm,
  margin: 0,
  minHeight: '1.5em',
  color: theme.maker.text.secondary,
}));

export const DoneBanner = styled('div')(({ theme }) => ({
  ...theme.typography.label,
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: theme.maker.space.xs,
  padding: `${theme.maker.space.sm}px ${theme.maker.space.md}px`,
  borderRadius: theme.maker.corner.container,
  background: theme.maker.lozenge.success.bg,
  color: theme.maker.lozenge.success.fg,
  '& b': { fontWeight: 600 },
  '& svg': { flex: 'none' },
}));

/** Words of any length inside a row, such as a title in a link. */
export const AnyLength = styled('span')({ minWidth: 0, overflowWrap: 'anywhere' });

export const MidwayRoot = styled('div')({ '&:focus': { outline: 'none' } });
