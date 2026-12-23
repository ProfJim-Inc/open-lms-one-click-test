'use client';

import { styled } from '@mui/material/styles';

/** The heading of the modules, with the way to change them beside it. */
export const TitleRow = styled('div')({
  gridArea: 'title',
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'baseline',
  justifyContent: 'space-between',
  gap: '0 16px',
  minWidth: 0,
});

/** A module with nothing in it. The line under its head stands in for the list. */
export const EmptyModule = styled('p')(({ theme }) => ({
  ...theme.typography.bodySm,
  margin: 0,
  padding: '14px 0',
  color: theme.maker.text.secondary,
}));
