'use client';

import { styled } from '@mui/material/styles';
import { SHORT_SCREEN } from '@open-lms/maker-ui';
import { Card } from '../../../_ui/parts';

export const Page = styled('div')(({ theme }) => ({
  display: 'grid',
  justifyItems: 'center',
  gap: theme.maker.space.xl,
  minWidth: 0,
  textAlign: 'center',
  // On a phone held sideways the message and its buttons sit left of the course, with no scrolling.
  [SHORT_SCREEN]: {
    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
    alignItems: 'center',
    gap: theme.maker.space.md,
    '& > :nth-of-type(2)': { gridColumn: 2, gridRow: '1 / span 2' },
  },
}));

export const Said = styled('div')(({ theme }) => ({
  display: 'grid',
  justifyItems: 'center',
  gap: theme.maker.space.sm,
  maxWidth: 620,
}));

export const Tick = styled('span')(({ theme }) => ({
  display: 'grid',
  placeItems: 'center',
  width: 72,
  height: 72,
  margin: 10,
  [SHORT_SCREEN]: { width: 44, height: 44 },
  borderRadius: theme.maker.corner.pill,
  color: theme.maker.scale.paper['50'],
  background: theme.maker.scale.teal['500'],
  boxShadow: `0 0 0 10px ${theme.maker.scale.teal['50']}`,
}));

export const Eyebrow = styled('span')(({ theme }) => ({
  ...theme.typography.eyebrow,
  color: theme.maker.scale.gold['700'],
}));

export const Title = styled('h1')(({ theme }) => ({
  ...theme.typography.pageTitle,
  margin: 0,
  color: theme.maker.scale.teal['700'],
}));

export const Lead = styled('p')(({ theme }) => ({
  ...theme.typography.bodyLg,
  margin: 0,
  color: theme.maker.text.secondary,
}));

export const CourseCard = styled(Card)(({ theme }) => ({
  display: 'flex',
  alignItems: 'center',
  gap: theme.maker.space.md,
  boxSizing: 'border-box',
  width: '100%',
  maxWidth: 620,
  padding: theme.maker.space.sm,
  textAlign: 'start',
  '& > img': {
    flex: 'none',
    width: 'min(150px, 34%)',
    aspectRatio: '16 / 10',
    objectFit: 'cover',
    borderRadius: theme.maker.corner.default,
  },
  '& > div': { flex: 1, minWidth: 0 },
  // Too narrow for both side by side: the picture goes above the name and the link.
  [theme.breakpoints.down('sm')]: {
    flexDirection: 'column',
    alignItems: 'stretch',
    '& > img': { width: '100%' },
  },
}));

export const Name = styled('p')(({ theme }) => ({
  ...theme.typography.cardTitle,
  margin: 0,
  overflowWrap: 'anywhere',
}));

export const Meta = styled('p')(({ theme }) => ({
  ...theme.typography.bodySm,
  margin: 0,
  color: theme.maker.text.secondary,
}));

export const LinkRow = styled('div')(({ theme }) => ({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: theme.maker.space.xs,
  marginTop: theme.maker.space.xs,
}));

/** Cut at its end where there is no room. The button copies all of it. */
export const LinkText = styled('span')(({ theme }) => ({
  ...theme.typography.bodySm,
  boxSizing: 'border-box',
  flex: '1 1 180px',
  minWidth: 0,
  padding: '9px 12px',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
  color: theme.maker.text.primary,
  border: `1px solid ${theme.maker.border.default}`,
  borderRadius: theme.maker.corner.controlSm,
}));

export const Next = styled('div')(({ theme }) => ({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  justifyContent: 'center',
  gap: theme.maker.space.md,
  [theme.breakpoints.down('sm')]: { width: '100%', '& > button': { flexGrow: 1 } },
}));
