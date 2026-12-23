'use client';

import { styled } from '@mui/material/styles';
import { Card } from '../../../_ui/parts';

export const Stack = styled('div')(({ theme }) => ({
  display: 'grid',
  gap: theme.maker.space.lg,
  minWidth: 0,
}));

export const Section = styled('section')({ minWidth: 0 });

/** The title stands above the card, as the curriculum's does. */
export const Head = styled('div')(({ theme }) => ({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: theme.maker.space.sm,
  marginBottom: 18,
}));

export const Title = styled('h2')(({ theme }) => ({
  ...theme.typography.sectionTitle,
  margin: '0 0 6px',
  color: theme.maker.scale.teal['700'],
}));

/** What came of a change. An empty message takes no room. */
export const Messages = styled('div')(({ theme }) => ({
  '& > :not(:empty)': { marginBottom: theme.maker.space.md },
}));

export const Frame = styled(Card)(({ theme }) => ({
  padding: '10px 22px',
  borderRadius: 20,
  [theme.breakpoints.down('sm')]: { padding: '8px 16px' },
}));

/** The groups and teams. It takes focus when the row that had it goes, so it has no outline. */
export const List = styled('div')(({ theme }) => ({
  display: 'grid',
  justifyItems: 'start',
  gap: theme.maker.space.md,
  minWidth: 0,
  overflowWrap: 'anywhere',
  '& > ul': { width: '100%' },
  '& > ul b': { fontSize: 15.5, lineHeight: 1.3 },
  '& > ul small': { fontSize: 13.5 },
  '& > :not(ul)': { marginBlock: theme.maker.space.xs },
  '&:focus': { outline: 'none' },
}));

export const Text = styled('p')(({ theme }) => ({
  ...theme.typography.bodySm,
  margin: 0,
  color: theme.maker.text.secondary,
}));

export const Count = styled('p')(({ theme }) => ({
  ...theme.typography.label,
  margin: 0,
  color: theme.maker.text.primary,
}));
