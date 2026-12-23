'use client';

import { styled } from '@mui/material/styles';

export const Stack = styled('div')(({ theme }) => ({
  display: 'grid',
  gap: theme.maker.space.sm,
  minWidth: 0,
}));

/** It takes focus when "Show more" goes away, so it has no outline of its own. */
export const Items = styled('ul')({
  listStyle: 'none',
  margin: 0,
  padding: 0,
  minWidth: 0,
  '&:focus': { outline: 'none' },
  '&[aria-busy="true"]': { opacity: 0.55 },
});

export const Item = styled('li')(({ theme }) => ({
  display: 'flex',
  alignItems: 'center',
  gap: theme.maker.space.sm,
  minWidth: 0,
  padding: '10px 2px',
  '& + &': { borderTop: `1px solid ${theme.maker.border.default}` },
  '& > img': {
    flex: 'none',
    width: 64,
    aspectRatio: '16 / 10',
    objectFit: 'cover',
    borderRadius: theme.maker.corner.default,
  },
  '& > button': {
    flex: 'none',
    '@media (pointer: coarse)': { minHeight: 44, minWidth: 44 },
  },
}));

export const Words = styled('span')({
  flex: 1,
  display: 'grid',
  gap: 2,
  minWidth: 0,
  overflowWrap: 'anywhere',
});

export const Name = styled('span')(({ theme }) => ({
  ...theme.typography.label,
  color: theme.maker.text.primary,
}));

export const Quiet = styled('span')(({ theme }) => ({
  ...theme.typography.bodySm,
  color: theme.maker.text.secondary,
}));

export const Nothing = styled('p')(({ theme }) => ({
  ...theme.typography.bodySm,
  margin: 0,
  padding: '20px 0',
  textAlign: 'center',
  color: theme.maker.text.secondary,
}));
