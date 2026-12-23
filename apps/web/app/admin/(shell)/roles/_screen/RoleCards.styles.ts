'use client';

import { styled } from '@mui/material/styles';

const TWO_COLUMNS = '@container page (min-width: 560px)';

export const Cards = styled('ul')(({ theme }) => ({
  listStyle: 'none',
  margin: 0,
  padding: 0,
  display: 'grid',
  gap: theme.maker.space.sm,
}));

export const Heading = styled('h2')({ margin: 0 });

export const Toggle = styled('button')(({ theme }) => ({
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr) auto',
  alignItems: 'center',
  columnGap: theme.maker.space.sm,
  width: '100%',
  minHeight: 64,
  padding: theme.maker.space.md,
  border: 0,
  borderRadius: 'inherit',
  background: 'transparent',
  color: theme.maker.text.primary,
  textAlign: 'start',
  cursor: 'pointer',
  '&:focus-visible': { outline: `2px solid ${theme.maker.border.focused}`, outlineOffset: -4 },
}));

export const Name = styled('span')(({ theme }) => ({
  ...theme.typography.cardTitle,
  overflowWrap: 'anywhere',
}));

export const Facts = styled('span')(({ theme }) => ({
  ...theme.typography.bodySm,
  gridColumn: 1,
  color: theme.maker.text.secondary,
}));

export const Turn = styled('span')(({ theme }) => ({
  gridColumn: 2,
  gridRow: '1 / span 2',
  display: 'grid',
  color: theme.maker.text.secondary,
  transition: 'transform 150ms',
  '[aria-expanded="true"] > &': { transform: 'rotate(180deg)' },
  '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
}));

export const Allowed = styled('ul')(({ theme }) => ({
  listStyle: 'none',
  margin: 0,
  padding: `0 ${theme.maker.space.md}px ${theme.maker.space.sm}px`,
  display: 'grid',
  columnGap: theme.maker.space.xl,
  '&[hidden]': { display: 'none' },
  [TWO_COLUMNS]: { gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' },
  '& > li': {
    ...theme.typography.bodySm,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: theme.maker.space.sm,
    minHeight: 44,
    borderTop: `1px solid ${theme.maker.border.default}`,
  },
}));
