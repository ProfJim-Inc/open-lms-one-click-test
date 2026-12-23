'use client';

import { styled } from '@mui/material/styles';

export const Stack = styled('div')(({ theme }) => ({
  display: 'grid',
  gap: theme.maker.space.lg,
  minWidth: 0,
}));

export const Form = Stack.withComponent('form');

/** The fields keep a readable width on a wide screen. */
export const Fields = styled(Stack)({ maxWidth: 560 });

export const Row = styled('div')(({ theme }) => ({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: theme.maker.space.sm,
  minWidth: 0,
}));

export const SavedRow = styled(Row)({ maxWidth: 560 });

/** Maker's radios, each in a flat card of its own: two in a row where there is room. */
export const ProviderCards = styled('div')(({ theme }) => ({
  '& [role=radiogroup]': {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))',
    gap: theme.maker.space.sm,
  },
  '& [role=radio]': {
    padding: theme.maker.space.md,
    border: `1px solid ${theme.maker.border.default}`,
    borderRadius: theme.maker.corner.controlMd,
  },
  '& [role=radio][aria-checked=true]': { borderColor: theme.maker.border.focused },
}));

/** A provider's mark and its name on one line. */
export const Named = styled('span')(({ theme }) => ({
  display: 'inline-flex',
  alignItems: 'center',
  gap: theme.maker.space.sm,
}));

export const SavedKey = styled('div')(({ theme }) => ({
  ...theme.typography.bodySm,
  display: 'grid',
  flex: '1 1 240px',
  minWidth: 0,
  overflowWrap: 'anywhere',
  '& > span': { color: theme.maker.text.secondary },
}));

/** Always there and one line tall, so the page does not move when it speaks. */
export const Said = styled('p')(({ theme }) => ({
  ...theme.typography.bodySm,
  margin: 0,
  minHeight: '1.5em',
  color: theme.maker.text.secondary,
}));
