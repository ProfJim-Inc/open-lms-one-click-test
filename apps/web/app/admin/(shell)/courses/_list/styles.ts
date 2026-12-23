'use client';

import { styled } from '@mui/material/styles';
import { MEDIA_CARD_CELL, SHORT_SCREEN, ToggleGroup } from '@open-lms/maker-ui';
import { ShellLink } from '../../../_ui/parts';

/** The categories on the left and the search on the right, as in Maker's course library. */
export const Toolbar = styled('div')({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: '20px 32px',
  minWidth: 0,
});

export const Find = styled('div')({
  display: 'flex',
  flex: '1 1 320px',
  gap: 12,
  maxWidth: 460,
  minWidth: 0,
  '* + &': { marginLeft: 'auto' },
  '& > :not(button)': { flex: 1, minWidth: 0 },
  '& > button': { flex: 'none', minHeight: 44 },
  '@media (max-width: 759.95px)': { flexBasis: '100%', maxWidth: 'none' },
});

export const Choices = styled('div')({ display: 'grid', gap: 20, justifyItems: 'stretch' });

export const Pills = styled(ToggleGroup)(({ theme }) => ({
  gap: 8,
  padding: 0,
  background: 'none',
  border: 0,
  borderRadius: 0,
  '& button': {
    minHeight: 32,
    padding: '0 12px',
    overflowWrap: 'anywhere',
    whiteSpace: 'normal',
    color: theme.maker.text.primary,
    background: theme.maker.surface.card,
    border: `1px solid ${theme.maker.border.bold}`,
    borderRadius: 999,
    '@media (pointer: coarse)': { minHeight: 44, padding: '0 16px' },
  },
  '& button[aria-pressed="true"]': { borderColor: theme.maker.surface.action },
}));

export const ListStack = styled('div')(({ theme }) => ({
  display: 'grid',
  gap: 40,
  minWidth: 0,
  [theme.breakpoints.down('md')]: { gap: 28 },
}));

export const Sections = styled('div')(({ theme }) => ({
  display: 'grid',
  gap: 64,
  minWidth: 0,
  [theme.breakpoints.down('md')]: { gap: 44 },
}));

export const Section = styled('section')({ display: 'grid', gap: 20, minWidth: 0 });

export const SectionName = styled('div')({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'baseline',
  gap: '2px 14px',
  minWidth: 0,
  overflowWrap: 'anywhere',
});

export const Count = styled('span')(({ theme }) => ({
  ...theme.typography.bodySm,
  color: theme.maker.text.secondary,
}));

/** The state of a course in its row, with who does not see it under that. */
export const Status = styled('span')({
  display: 'grid',
  justifyItems: 'start',
  gap: 4,
  '& > :empty': { display: 'none' },
});

/** Cards beside each other on a wide screen: few enough to leave air around each. */
export const WIDE_COLUMNS = 3;
const WIDE = '@media (min-width: 880px)';
const SMALL_CARDS = '@media (min-width: 1080px)';

/** The courses. It takes focus after a page change, so it has no outline of its own. */
export const Grid = styled('ul')({
  listStyle: 'none',
  margin: 0,
  padding: 0,
  display: 'grid',
  // Two across on a phone, so six courses show where one across would show two.
  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
  gap: '20px 14px',
  '@media (min-width: 600px)': { gap: 24 },
  [WIDE]: {
    gridTemplateColumns: `repeat(${WIDE_COLUMNS}, minmax(0, 1fr))`,
    gap: '40px 32px',
    [`&[data-row] > li:nth-of-type(n + ${WIDE_COLUMNS + 1})`]: { display: 'none' },
  },
  [SMALL_CARDS]: {
    '&[data-small]': { gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 24 },
  },
  [SHORT_SCREEN]: { gap: 16 },
  '& > li': { ...MEDIA_CARD_CELL, minWidth: 0 },
  minWidth: 0,
  '&:focus': { outline: 'none' },
  '&[aria-busy="true"]': { opacity: 0.55 },
});

/** The courses as rows. It takes focus after a page change, like the cards. */
export const TableBox = styled('div')({ minWidth: 0, '&:focus': { outline: 'none' } });

// Both are in the page and the width decides which is drawn, so a phone's first paint is right.
export const WideRows = styled('div')(({ theme }) => ({
  minWidth: 0,
  [theme.breakpoints.down('md')]: { display: 'none' },
}));

export const NarrowRows = styled('div')(({ theme }) => ({
  minWidth: 0,
  display: 'none',
  overflowWrap: 'anywhere',
  [theme.breakpoints.down('md')]: { display: 'block' },
}));

export const RowLink = styled(ShellLink)(({ theme }) => ({
  ...theme.typography.label,
  display: 'flex',
  alignItems: 'center',
  gap: theme.maker.space.sm,
  minHeight: 44,
  color: theme.maker.text.primary,
  textDecoration: 'none',
  overflowWrap: 'anywhere',
  '& > img': {
    flex: 'none',
    width: 64,
    height: 44,
    objectFit: 'cover',
    borderRadius: theme.maker.corner.default,
  },
  '&:hover': { textDecoration: 'underline', textUnderlineOffset: 3 },
  '&:focus-visible': { outline: `2px solid ${theme.maker.border.focused}`, outlineOffset: 2 },
}));
