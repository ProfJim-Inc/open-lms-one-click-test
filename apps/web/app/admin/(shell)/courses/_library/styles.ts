'use client';

import { styled } from '@mui/material/styles';

/** The search takes the room there is; the type sits beside it, or under it on a phone. */
export const Toolbar = styled('div')({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'start',
  gap: 12,
  minWidth: 0,
  '& > :first-of-type': { flex: '1 1 220px', minWidth: 0 },
});

export const TypeSelect = styled('div')(({ theme }) => ({
  flex: 'none',
  width: 190,
  [theme.breakpoints.down('sm')]: { width: '100%' },
}));

export const ShowAll = styled('div')({ display: 'grid', justifyItems: 'center' });
