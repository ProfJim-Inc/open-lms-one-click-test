'use client';

import { styled } from '@mui/material/styles';
import { SHORT_SCREEN } from '@open-lms/maker-ui';
import { Card } from '../../../_ui/parts';

/** On a phone the fields sit on the page itself: a card would only take their width. */
export const FormCard = styled(Card)(({ theme }) => ({
  display: 'grid',
  gap: theme.maker.space.lg,
  padding: theme.maker.space.xl,
  [theme.breakpoints.down('sm')]: {
    padding: 0,
    background: 'none',
    border: 0,
    borderRadius: 0,
    boxShadow: 'none',
  },
  [SHORT_SCREEN]: { gap: theme.maker.space.md, padding: theme.maker.space.lg },
}));

export const Title = styled('h1')(({ theme }) => ({
  ...theme.typography.pageTitle,
  margin: 0,
  color: theme.maker.scale.teal['700'],
  '&:focus': { outline: 'none' },
}));

export const Lead = styled('p')(({ theme }) => ({
  ...theme.typography.body1,
  margin: 0,
  marginTop: theme.maker.space.xs,
  color: theme.maker.text.secondary,
}));

/** The name and the description side by side where the screen is wide but short. */
export const Fields = styled('div')(({ theme }) => ({
  display: 'grid',
  gap: theme.maker.space.lg,
  minWidth: 0,
  [SHORT_SCREEN]: { gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', alignItems: 'start' },
}));
