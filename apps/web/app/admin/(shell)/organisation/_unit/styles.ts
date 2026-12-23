'use client';

import { styled } from '@mui/material/styles';
import { MIN_TOUCH_TARGET } from '../../../_ui/touch';
import { whenNarrow } from '../_tree/styles';

export const Row = styled('div')(({ theme }) => ({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: theme.maker.space.xs,
  minWidth: 0,
}));

/**
 * The unit's change buttons. Where the card has the page to itself a thumb is the pointer, so
 * they are drawn at the full touch size, not only hit at it.
 */
export const Actions = styled(Row)(whenNarrow({ '& > button': { minHeight: MIN_TOUCH_TARGET } }));

// It takes the focus when the row that held it is removed; it is not a control, so it draws no ring.
export const People = styled('ul')({
  listStyle: 'none',
  margin: 0,
  padding: 0,
  minWidth: 0,
  '&:focus': { outline: 'none' },
});

/** What ends a row. It sits over the row's link, so it is its own target. */
export const RowEnd = styled('span')({ position: 'relative', marginInlineStart: 'auto' });

// The name's link fills the nearest positioned box, so the row is one: all of it opens the person.
export const PersonItem = styled('li')(({ theme }) => ({
  position: 'relative',
  display: 'grid',
  gap: theme.maker.space.xxs,
  paddingBlock: theme.maker.space.sm,
  overflowWrap: 'anywhere',
  '& + &': { borderTop: `1px solid ${theme.maker.border.default}` },
}));

export const PersonName = styled('span')(({ theme }) => ({
  ...theme.typography.label,
  color: theme.maker.text.primary,
}));

/** Takes the focus when a unit opens on a phone; it is not a control, so it draws no ring. */
export const CardTop = styled('div')(({ theme }) => ({
  minWidth: 0,
  // Focus scrolls it to the top of the window, where the phone's bar would cover the way back.
  scrollMarginTop: theme.maker.additive.shell.phoneBarHeight + theme.maker.space.sm,
  '&:focus': { outline: 'none' },
}));

export const LoadingBox = styled('div')(({ theme }) => ({
  display: 'flex',
  justifyContent: 'center',
  padding: theme.maker.space.xl,
}));
