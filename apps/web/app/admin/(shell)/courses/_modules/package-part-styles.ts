'use client';

import { styled } from '@mui/material/styles';

export const PackageArea = styled('div')(({ theme }) => ({
  display: 'grid',
  gap: theme.maker.space.md,
  minWidth: 0,
}));

/** A part of the upload page, without the card it has there. */
export const Plain = styled('div')({
  minWidth: 0,
  // Twice, to win over the card's own class.
  '&& > *': { padding: 0, border: 0, background: 'none', boxShadow: 'none' },
});
