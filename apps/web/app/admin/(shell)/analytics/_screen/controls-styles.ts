'use client';

import { styled } from '@mui/material/styles';

/** Team, period and export: in a row, or one under the other where a phone has no room. */
export const Controls = styled('div')(({ theme }) => ({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: theme.maker.space.sm,
  minWidth: 0,
}));

export const TeamField = styled('div')(({ theme }) => ({
  width: 200,
  [theme.breakpoints.down('sm')]: { width: '100%' },
}));
