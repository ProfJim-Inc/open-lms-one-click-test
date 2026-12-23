'use client';

import { styled } from '@mui/material/styles';

export const Fields = styled('div')(({ theme }) => ({
  display: 'grid',
  justifyItems: 'start',
  gap: theme.maker.space.lg,
  minWidth: 0,
}));

/** Always there and one line tall, so the page does not move when it speaks. */
export const Said = styled('p')(({ theme }) => ({
  ...theme.typography.bodySm,
  margin: 0,
  minHeight: '1.5em',
  color: theme.maker.text.secondary,
}));
