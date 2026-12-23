'use client';

import { styled } from '@mui/material/styles';
import { Body, FileName } from '../_upload/styles';

export const Area = styled(Body)({ '&:focus': { outline: 'none' } });

export const WorkingName = styled(FileName)({ '&:focus': { outline: 'none' } });

export const Reasons = styled('ul')(({ theme }) => ({
  margin: 0,
  marginTop: theme.maker.space.xs,
  paddingInlineStart: theme.maker.space.lg,
  '& > li + li': { marginTop: theme.maker.space.xxs },
}));

export const RefusedTitle = styled('h2')(({ theme }) => ({
  ...theme.typography.label,
  margin: 0,
  overflowWrap: 'anywhere',
  color: theme.maker.text.primary,
  '&:focus': { outline: 'none' },
}));

export const Reason = styled('p')(({ theme }) => ({ margin: 0, marginTop: theme.maker.space.xxs }));

export const Waiting = styled('div')(({ theme }) => ({
  display: 'grid',
  gridTemplateColumns: 'auto minmax(0, 1fr)',
  alignItems: 'center',
  gap: theme.maker.space.sm,
}));

export const Technical = styled('details')(({ theme }) => ({
  ...theme.typography.bodySm,
  color: theme.maker.text.secondary,
  '& > summary': {
    width: 'fit-content',
    paddingBlock: theme.maker.space.xs,
    borderRadius: theme.maker.corner.default,
    cursor: 'pointer',
    color: theme.maker.text.primary,
    [theme.breakpoints.down('sm')]: { paddingBlock: theme.maker.space.sm },
    '&:focus-visible': { outline: `2px solid ${theme.maker.border.focused}`, outlineOffset: 2 },
  },
}));
