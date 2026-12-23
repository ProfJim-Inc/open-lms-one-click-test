'use client';

import { styled } from '@mui/material/styles';

/** One track that takes all the room there is, and no more. */
const WHOLE = 'minmax(0, 1fr)';

/** The portrait beside the fields, or above them where there is no room. */
export const Columns = styled('div')(({ theme }) => ({
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 280px) minmax(0, 1fr)',
  gap: 40,
  alignItems: 'start',
  [theme.breakpoints.down('md')]: { gridTemplateColumns: WHOLE, gap: 28 },
}));

export const Fields = styled('div')({ display: 'grid', gap: 24, minWidth: 0 });

/** The coach as learners see it: on dark glass, standing on the lower edge. */
export const Portrait = styled('div')(({ theme }) => ({
  display: 'grid',
  // One row as high as the box, so the whole portrait fits in it.
  gridTemplateRows: WHOLE,
  placeItems: 'end center',
  height: 220,
  overflow: 'hidden',
  color: theme.maker.text.onAction,
  background: theme.maker.rail.bg,
  borderRadius: theme.maker.corner.controlSm,
  '& img': {
    display: 'block',
    width: '100%',
    height: '100%',
    objectFit: 'contain',
    objectPosition: 'bottom',
  },
  '& span': { ...theme.typography.h1, alignSelf: 'center' },
}));

export const LinkRow = styled('div')(({ theme }) => ({
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr) auto',
  gap: 12,
  alignItems: 'start',
  // Beside the field and not beside its label.
  '& > :last-child': { marginTop: 23 },
  [theme.breakpoints.down('sm')]: {
    gridTemplateColumns: WHOLE,
    '& > :last-child': { marginTop: 0 },
  },
}));
