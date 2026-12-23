'use client';

import { styled } from '@mui/material/styles';

export const Instead = styled('p')(({ theme }) => ({
  ...theme.typography.bodySm,
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: `0 ${theme.maker.space.xs}px`,
  margin: 0,
  color: theme.maker.text.secondary,
}));
