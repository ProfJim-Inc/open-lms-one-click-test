'use client';

import { styled } from '@mui/material/styles';

const WRAP = 'anywhere';
// The design-system textarea counts 12px of clear space above and below its lines in its height.
const linesTall = (lines: number): string => `calc(${lines}lh + 24px)`;

export const Form = styled('form')(({ theme }) => ({
  display: 'grid',
  gap: theme.maker.space.md,
  minWidth: 0,
}));

export const Stack = styled('div')(({ theme }) => ({
  display: 'grid',
  gap: theme.maker.space.md,
  minWidth: 0,
}));

/** The field and what is said about what was typed in it, read as one. */
export const FieldGroup = styled('div')(({ theme }) => ({
  display: 'grid',
  gap: theme.maker.space.xs,
  minWidth: 0,
  // Two lines to start. It grows with what is typed up to six where the browser can do that,
  // then a pasted list of a hundred lines scrolls in the field, so the buttons stay in view.
  '& textarea': {
    fieldSizing: 'content',
    minHeight: linesTall(2),
    maxHeight: `min(40vh, ${linesTall(6)})`,
  },
}));

export const Quiet = styled('p')(({ theme }) => ({
  ...theme.typography.bodySm,
  margin: 0,
  color: theme.maker.text.secondary,
  overflowWrap: WRAP,
}));

/** Takes focus when the results are shown, so it has no outline of its own. */
export const Summary = styled('h3')(({ theme }) => ({
  ...theme.typography.sectionHeader,
  margin: 0,
  color: theme.maker.text.primary,
  overflowWrap: WRAP,
  '&:focus': { outline: 'none' },
}));

export const Rows = styled('ul')(({ theme }) => ({
  display: 'grid',
  margin: 0,
  padding: 0,
  listStyle: 'none',
  minWidth: 0,
  borderTop: `1px solid ${theme.maker.border.default}`,
}));

/** The address, then its tag and what can be done about it; these drop under a long address. */
export const Row = styled('li')(({ theme }) => ({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: `${theme.maker.space.xs}px ${theme.maker.space.md}px`,
  minWidth: 0,
  padding: `${theme.maker.space.sm}px 0`,
  borderBottom: `1px solid ${theme.maker.border.default}`,
}));

export const RowText = styled('div')(({ theme }) => ({
  flex: '1 1 220px',
  display: 'grid',
  gap: theme.maker.space.xxs,
  minWidth: 0,
}));

export const RowEmail = styled('span')(({ theme }) => ({
  ...theme.typography.body,
  color: theme.maker.text.primary,
  overflowWrap: WRAP,
}));

export const RowEnd = styled('div')(({ theme }) => ({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: theme.maker.space.xs,
  minWidth: 0,
}));

/** A link to copy, on the inset ground: it wraps where a field would cut it short. */
export const LinkBox = styled('div')(({ theme }) => ({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: `${theme.maker.space.xs}px ${theme.maker.space.md}px`,
  minWidth: 0,
  padding: theme.maker.space.sm,
  borderRadius: theme.maker.corner.controlLg,
  background: theme.maker.surface.inset,
}));

export const LinkText = styled('div')(({ theme }) => ({
  flex: '1 1 240px',
  display: 'grid',
  gap: theme.maker.space.xxs,
  minWidth: 0,
  overflowWrap: WRAP,
}));

export const Term = styled('span')(({ theme }) => ({
  ...theme.typography.caption,
  color: theme.maker.text.secondary,
}));

/** Takes focus when the control that was used is gone, so it has no outline of its own. */
export const Said = styled('div')({ minWidth: 0, '&:focus': { outline: 'none' } });

/** When an invite went out, under the person's status. */
export const When = styled('span')(({ theme }) => ({
  ...theme.typography.caption,
  minWidth: 0,
  color: theme.maker.text.secondary,
  // One line, so a row with an invite is as tall as one without.
  whiteSpace: 'nowrap',
  display: 'inline-flex',
  alignItems: 'center',
  gap: theme.maker.space.xxs,
  '&[data-problem]': { color: theme.maker.text.primary },
  '& svg': { flex: 'none', color: theme.maker.additive.notice.warning.bar },
}));
