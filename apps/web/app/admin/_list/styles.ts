'use client';

import { styled } from '@mui/material/styles';
import { ShellLink } from '../_ui/parts';

/**
 * How wide the page's own content is, whatever the window or the menu takes. Under `phone` a
 * list draws its rows as cards; from `desktop` it has room for the full toolbar.
 */
export const PHONE_CONTENT = '@container page (max-width: 559.95px)';
export const DESKTOP_CONTENT = '@container page (min-width: 1000px)';

/** A list and what goes with it. The parts inside ask how wide it is. */
export const ListStack = styled('div')(({ theme }) => ({
  container: 'page / inline-size',
  display: 'grid',
  gap: theme.maker.space.md,
  minWidth: 0,
}));

export const PagerRoot = styled('nav')(({ theme }) => ({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: theme.maker.space.sm,
  minWidth: 0,
}));

export const PagerCount = styled('p')(({ theme }) => ({
  ...theme.typography.bodySm,
  margin: 0,
  color: theme.maker.text.secondary,
}));

export const PagerButtons = styled('div')(({ theme }) => ({
  display: 'flex',
  flexWrap: 'wrap',
  gap: theme.maker.space.xs,
}));

export const Hint = styled('p')(({ theme }) => ({
  ...theme.typography.caption,
  margin: 0,
  color: theme.maker.text.secondary,
}));

export const SearchBlock = styled('div')(({ theme }) => ({
  display: 'grid',
  gap: theme.maker.space.xxs,
  minWidth: 0,
}));

/** The rows themselves. They take focus after a page change, so they have no outline of their own. */
export const Results = styled('div')(({ theme }) => ({
  minWidth: 0,
  // A page change scrolls them to the top of the window, where the phone's bar would cover them.
  scrollMarginTop: theme.maker.additive.shell.phoneBarHeight + theme.maker.space.sm,
  '&:focus': { outline: 'none' },
}));

// The table and the cards are both in the page; the width decides which one is drawn, so the
// first paint is right on a phone without waiting for JavaScript.
export const WideOnly = styled('div')({
  minWidth: 0,
  [PHONE_CONTENT]: { display: 'none' },
});

export const NarrowOnly = styled('div')({
  minWidth: 0,
  display: 'none',
  // Inherited by the rows, so a long name wraps instead of widening the page.
  overflowWrap: 'anywhere',
  [PHONE_CONTENT]: { display: 'block' },
  '&[aria-busy="true"]': { opacity: 0.55 },
});

export const Muted = styled('span')(({ theme }) => ({ color: theme.maker.text.secondary }));

/** A table's first cell: a picture or initials, then two lines of text. */
export const LeadCell = styled('div')(({ theme }) => ({
  position: 'relative',
  display: 'flex',
  alignItems: 'center',
  gap: theme.maker.space.sm,
  minWidth: 0,
  minHeight: 44,
}));

/** As wide as the cell leaves it, so a line is cut at the end of the column and not of the name. */
export const LeadText = styled('div')({ display: 'grid', flex: '1 1 0', minWidth: 0 });

export const NameLink = styled(ShellLink)(({ theme }) => ({
  ...theme.typography.label,
  justifySelf: 'start',
  color: theme.maker.text.primary,
  textDecoration: 'none',
  overflowWrap: 'anywhere',
  borderRadius: theme.maker.corner.controlSm,
  // The whole cell opens the row, not only the letters of its name.
  '&::after': { content: '""', position: 'absolute', inset: 0 },
  '&:hover': { textDecoration: 'underline', textUnderlineOffset: 3 },
  '&:focus-visible': { outline: `2px solid ${theme.maker.border.focused}`, outlineOffset: 2 },
}));

export const SecondLine = styled('span')(({ theme }) => ({
  ...theme.typography.bodySm,
  minWidth: 0,
  color: theme.maker.text.secondary,
  overflowWrap: 'anywhere',
}));

/**
 * An email under a name in a table. It is cut where the column ends, never broken in the middle
 * of a word, and it asks for no room of its own; the page the row opens has all of it.
 */
export const EmailLine = styled('span')(({ theme }) => ({
  ...theme.typography.bodySm,
  width: 0,
  minWidth: '100%',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
  color: theme.maker.text.secondary,
}));

/** The same rows on a phone: one link each, split by a line. */
export const Rows = styled('ul')({ margin: 0, padding: 0, listStyle: 'none' });

export const RowItem = styled('li')(({ theme }) => ({
  '& + &': { borderTop: `1px solid ${theme.maker.border.default}` },
}));

export const RowLink = styled(ShellLink)(({ theme }) => ({
  display: 'flex',
  alignItems: 'flex-start',
  gap: theme.maker.space.sm,
  minWidth: 0,
  padding: `14px ${theme.maker.space.md}px`,
  color: theme.maker.text.primary,
  textDecoration: 'none',
  '&:hover': { background: theme.maker.surface.tertiaryHover },
  '&:focus-visible': { outline: `2px solid ${theme.maker.border.focused}`, outlineOffset: -2 },
}));

export const RowText = styled('span')({ flex: 1, display: 'grid', gap: 2, minWidth: 0 });

export const RowTop = styled('span')(({ theme }) => ({
  display: 'flex',
  alignItems: 'flex-start',
  justifyContent: 'space-between',
  gap: theme.maker.space.xs,
  minWidth: 0,
}));

export const RowName = styled('span')(({ theme }) => ({
  ...theme.typography.body,
  minWidth: 0,
  fontWeight: theme.typography.fontWeightMedium,
}));

/** Cut on a phone; the page the row opens has all of it. */
export const RowCut = styled('span')(({ theme }) => ({
  ...theme.typography.bodySm,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
  color: theme.maker.text.secondary,
}));

/** A number at the end of a phone row's first line; it never wraps. */
export const RowCount = styled('span')(({ theme }) => ({
  ...theme.typography.bodySm,
  flex: 'none',
  color: theme.maker.text.secondary,
}));

/** A toolbar that holds only the search field. */
export const SearchOnly = styled('div')({
  display: 'grid',
  maxWidth: 560,
  minWidth: 0,
});
