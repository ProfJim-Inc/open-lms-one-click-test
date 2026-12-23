'use client';

import { styled } from '@mui/material/styles';
import { SectionCard } from '@open-lms/maker-ui';
import { Card } from '../../../_ui/parts';

const WRAP = 'anywhere';

// Room for the table at its narrowest and the card around it.
const TABLE_CONTENT = '@container page (min-width: 760px)';

export const Eyebrow = styled('span')(({ theme }) => ({
  ...theme.typography.eyebrow,
  display: 'block',
  color: theme.maker.scale.gold['700'],
}));

/** The page under its heading. The parts inside ask how wide it is, not the window. */
export const Page = styled('div')(({ theme }) => ({
  container: 'page / inline-size',
  display: 'grid',
  gap: theme.maker.space.lg,
  minWidth: 0,
}));

// The table and the cards are both in the page; the width decides which one is drawn, so the
// first paint is right without waiting for JavaScript.
export const TableOnly = styled(Card)(({ theme }) => ({
  display: 'none',
  padding: `${theme.maker.space.lg}px ${theme.maker.space.lg + theme.maker.space.xxs}px`,
  [TABLE_CONTENT]: { display: 'block' },
  // The card is the frame, so the table has none and its head is plain.
  '& [data-table-view]': { background: 'none', border: 0, borderRadius: 0 },
  '& thead th': { background: 'none', borderBottomColor: theme.maker.scale.stone['300'] },
}));

export const CardsOnly = styled('div')({
  minWidth: 0,
  [TABLE_CONTENT]: { display: 'none' },
});

/** Two cards side by side, one above the other on a phone. */
export const Pair = styled('div')(({ theme }) => ({
  display: 'grid',
  gap: theme.maker.space.lg,
  '@container page (min-width: 560px)': { gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' },
}));

export const Chain = styled('ul')(({ theme }) => ({
  listStyle: 'none',
  margin: 0,
  padding: 0,
  display: 'flex',
  flexWrap: 'wrap',
  gap: theme.maker.space.xs,
  '& li': { display: 'inline-flex', alignItems: 'center', gap: theme.maker.space.xs },
}));

export const Arrow = styled('span')(({ theme }) => ({ color: theme.maker.scale.gold['600'] }));

export const RoleHead = styled('span')(({ theme }) => ({
  display: 'inline-block',
  paddingBlock: theme.maker.space.xs,
  color: theme.maker.text.primary,
}));

/** How many hold a role, small under its name. */
export const Count = styled('span')(({ theme }) => ({
  ...theme.typography.caption,
  display: 'block',
  color: theme.maker.text.secondary,
}));

export const Small = styled('p')(({ theme }) => ({
  ...theme.typography.bodySm,
  margin: 0,
  color: theme.maker.text.secondary,
  overflowWrap: WRAP,
}));

// The design's tick: a filled teal square with a light check in it.
export const Mark = styled('span')(({ theme }) => ({
  display: 'inline-grid',
  placeItems: 'center',
  width: 20,
  height: 20,
  borderRadius: theme.maker.corner.controlSm,
  background: theme.maker.scale.teal['600'],
  color: theme.maker.surface.card,
}));

export const Muted = styled('span')(({ theme }) => ({ color: theme.maker.text.secondary }));

export const NoMark = styled('span')(({ theme }) => ({ color: theme.maker.scale.stone['400'] }));

export const Stack = styled('div')(({ theme }) => ({
  display: 'grid',
  gap: theme.maker.space.md,
  minWidth: 0,
}));

/** A card a link from another page lands on: clear of the phone's bar, which stays on top. */
export const LandingCard = styled(SectionCard)(({ theme }) => ({
  scrollMarginTop: theme.maker.additive.shell.phoneBarHeight + theme.maker.space.sm,
}));

export const HolderList = styled('ul')({ listStyle: 'none', margin: 0, padding: 0 });

export const Holder = styled('li')(({ theme }) => ({
  display: 'grid',
  gap: theme.maker.space.xs,
  paddingBlock: theme.maker.space.sm,
  minWidth: 0,
  '& + &': { borderTop: `1px solid ${theme.maker.border.default}` },
}));

export const HolderTop = styled('div')(({ theme }) => ({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: theme.maker.space.sm,
  minWidth: 0,
}));

export const Who = styled('div')(({ theme }) => ({
  flex: '1 1 200px',
  display: 'flex',
  alignItems: 'center',
  gap: theme.maker.space.sm,
  minWidth: 0,
}));

/** Cut where the row ends, never broken in the middle of a word; the person's page has all of it. */
export const Email = styled(Small)({
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
});

export const WhoText = styled('div')({ display: 'grid', minWidth: 0 });

export const NameLine = styled('span')(({ theme }) => ({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: theme.maker.space.xs,
  minWidth: 0,
  overflowWrap: WRAP,
}));

export const Row = styled('div')(({ theme }) => ({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: theme.maker.space.sm,
}));

export const Picker = styled('div')(({ theme }) => ({
  display: 'grid',
  gap: theme.maker.space.xs,
  maxWidth: 480,
  minWidth: 0,
}));
