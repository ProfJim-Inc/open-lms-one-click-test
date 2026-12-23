'use client';

import { styled } from '@mui/material/styles';
import { PageStack } from '../../../_ui/parts';

export const Wrap = styled('span')({ overflowWrap: 'anywhere' });

/** As wide as the last step of a new course, which shows the same thing. */
export const CoursePage = styled(PageStack)({
  width: '100%',
  maxWidth: 1100,
  marginInline: 'auto',
});

export const TopRow = styled('div')(({ theme }) => ({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: theme.maker.space.sm,
  minWidth: 0,
  // A long name is cut short instead of making the page wider than a phone.
  '& > nav': { minWidth: 0 },
}));

export const HeaderActions = styled('div')(({ theme }) => ({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: theme.maker.space.sm,
}));

export const Standing = styled('div')(({ theme }) => ({
  ...theme.typography.bodySm,
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: theme.maker.space.xs,
  color: theme.maker.text.secondary,
}));

/** What is in the way and what came of a change. An empty message takes no room. */
export const Messages = styled('div')(({ theme }) => ({
  minWidth: 0,
  '& > :not(:first-of-type):not(:empty)': { marginTop: theme.maker.space.md },
}));
