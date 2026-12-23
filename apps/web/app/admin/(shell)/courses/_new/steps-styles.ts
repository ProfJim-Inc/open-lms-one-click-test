'use client';

import { styled } from '@mui/material/styles';
import { SHORT_SCREEN } from '@open-lms/maker-ui';

const CIRCLE = 30;

export const Nav = styled('nav')({ minWidth: 0 });

export const Wide = styled('ol')(({ theme }) => ({
  listStyle: 'none',
  margin: 0,
  padding: 0,
  display: 'flex',
  justifyContent: 'center',
  alignItems: 'center',
  '& > li': { display: 'flex', alignItems: 'center' },
  '& > li + li::before': {
    content: '""',
    width: 'clamp(24px, 5vw, 64px)',
    height: 1.5,
    marginInline: theme.maker.space.sm,
    background: theme.maker.border.default,
  },
  [theme.breakpoints.down('md')]: { display: 'none' },
  [SHORT_SCREEN]: { display: 'none' },
}));

export const StepButton = styled('button')(({ theme }) => ({
  ...theme.typography.label,
  display: 'flex',
  alignItems: 'center',
  gap: 10,
  minHeight: 44,
  padding: 0,
  border: 0,
  background: 'none',
  color: theme.maker.text.secondary,
  whiteSpace: 'nowrap',
  cursor: 'pointer',
  borderRadius: theme.maker.corner.controlSm,
  '& > span': {
    display: 'grid',
    placeItems: 'center',
    boxSizing: 'border-box',
    width: CIRCLE,
    height: CIRCLE,
    border: `1.5px solid ${theme.maker.border.bold}`,
    borderRadius: theme.maker.corner.pill,
    background: theme.maker.surface.overlay,
  },
  '&[data-reached] > span': {
    borderColor: theme.maker.surface.action,
    background: theme.maker.surface.action,
    color: theme.maker.scale.paper['50'],
  },
  '&[aria-current]': { color: theme.maker.scale.teal['700'], fontWeight: 600 },
  '&:hover': { textDecoration: 'underline', textUnderlineOffset: 3 },
  '&:focus-visible': { outline: `2px solid ${theme.maker.border.focused}`, outlineOffset: 2 },
}));

export const Narrow = styled('div')(({ theme }) => ({
  display: 'none',
  gap: theme.maker.space.sm,
  minWidth: 0,
  '& > p': {
    ...theme.typography.bodySm,
    display: 'flex',
    justifyContent: 'space-between',
    gap: theme.maker.space.sm,
    margin: 0,
    color: theme.maker.text.secondary,
  },
  '& > p > span': { flexShrink: 0 },
  '& b': { ...theme.typography.label, minWidth: 0, color: theme.maker.scale.teal['700'] },
  [theme.breakpoints.down('md')]: { display: 'grid' },
  [SHORT_SCREEN]: { display: 'grid', gap: theme.maker.space.xs },
}));

export const Bars = styled('span')(({ theme }) => ({
  display: 'grid',
  gridTemplateColumns: 'repeat(3, 1fr)',
  gap: 6,
  '& > i': { height: 4, borderRadius: 2, background: theme.maker.surface.muted },
  '& > i[data-reached]': { background: theme.maker.surface.action },
}));
