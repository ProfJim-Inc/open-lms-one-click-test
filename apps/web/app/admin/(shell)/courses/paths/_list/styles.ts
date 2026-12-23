'use client';

import { styled } from '@mui/material/styles';

/** Two cards beside each other on a phone leave no room for a date. */
export const WideText = styled('span')(({ theme }) => ({
  [theme.breakpoints.down('sm')]: { display: 'none' },
}));
