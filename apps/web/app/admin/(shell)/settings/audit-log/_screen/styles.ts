'use client';

import { styled } from '@mui/material/styles';
import { PHONE_CONTENT } from '../../../../_list/styles';
import { Card } from '../../../../_ui/parts';
import { MIN_TOUCH_TARGET, touchArea } from '../../../../_ui/touch';

const WRAP = 'anywhere';

/** The part of the heading the design stresses. */
export const Stress = styled('em')(({ theme }) => ({
  fontStyle: 'normal',
  color: theme.maker.scale.teal['300'],
}));

const CHIP_HEIGHT = 32;
const CHIP_MAX_WIDTH = 320;

/** Small chips, as many to a line as fit. */
export const Filters = styled('div')(({ theme }) => ({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: `${theme.maker.space.sm}px ${theme.maker.space.xs}px`,
  minWidth: 0,
  '& > *': { position: 'relative', maxWidth: `min(100%, ${CHIP_MAX_WIDTH}px)` },
  // The label is for screen readers: the chip itself says what it narrows by.
  '& [id$="-label"]': {
    position: 'absolute',
    width: 1,
    height: 1,
    overflow: 'hidden',
    clipPath: 'inset(50%)',
    whiteSpace: 'nowrap',
  },
  '& button[aria-haspopup]': {
    ...theme.typography.caption,
    ...touchArea(CHIP_HEIGHT),
    gap: theme.maker.space.xxs,
    minWidth: 0,
    height: CHIP_HEIGHT,
    padding: `0 ${theme.maker.space.xs}px 0 ${theme.maker.space.sm}px`,
    borderRadius: CHIP_HEIGHT / 2,
    fontWeight: theme.typography.fontWeightMedium,
  },
}));

/** Taller than the chips beside it, for a thumb, without making their row taller. */
export const Clear = styled('div')(({ theme }) => ({
  margin: `${(CHIP_HEIGHT - MIN_TOUCH_TARGET) / 2}px ${theme.maker.space.xs}px`,
}));

/** The records: the region every admin list pages through, so a page change starts at its top. */
export { Results } from '../../../../_list/styles';

export const Party = styled('div')(({ theme }) => ({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: `0 ${theme.maker.space.xs}px`,
  minWidth: 0,
  overflowWrap: WRAP,
}));

/** A name with no page to open, set like one that has. */
export const Name = styled('span')(({ theme }) => ({
  ...theme.typography.label,
  color: theme.maker.text.primary,
}));

export const Small = styled('span')(({ theme }) => ({
  ...theme.typography.bodySm,
  display: 'block',
  color: theme.maker.text.secondary,
  overflowWrap: WRAP,
}));

export const Lead = styled('div')(({ theme }) => ({
  display: 'flex',
  alignItems: 'center',
  gap: theme.maker.space.sm,
  minWidth: 0,
}));

export const Record = styled('div')(({ theme }) => ({
  display: 'grid',
  minWidth: 0,
  padding: `14px ${theme.maker.space.md}px`,
}));

// Between a phone and a full table there is no room for a column of its own, so what a change
// was made to goes under the action.
const FULL_TABLE = '@container page (min-width: 720px)';
const WHAT_COLUMN = '& tr > :nth-of-type(4)';

export const WhatInAction = styled('div')({ [FULL_TABLE]: { display: 'none' } });

export const RecordTable = styled('div')(({ theme }) => ({
  minWidth: 0,
  [PHONE_CONTENT]: { display: 'none' },
  [WHAT_COLUMN]: { display: 'none' },
  [FULL_TABLE]: { [WHAT_COLUMN]: { display: 'table-cell' } },
  // The card around it is the frame.
  '& [data-table-view]': { background: 'none', border: 0, borderRadius: 0 },
  '& thead th': { background: 'none', borderBottomColor: theme.maker.border.input },
  '& time': { whiteSpace: 'nowrap' },
}));

/** The card the table lies in, with the design's room around the rows. */
export const TableCard = styled(Card)(({ theme }) => ({
  padding: `${theme.maker.space.lg}px ${theme.maker.space.lg + theme.maker.space.xxs}px`,
}));

export const RecordAction = styled('p')(({ theme }) => ({
  ...theme.typography.label,
  margin: 0,
  color: theme.maker.text.primary,
  overflowWrap: WRAP,
}));

export const Term = styled('span')(({ theme }) => ({
  ...theme.typography.caption,
  color: theme.maker.text.secondary,
}));

const TERM_WIDTH = 44;
const NAME_HEIGHT = 24;
const LINE_ROOM = 6;
// What a name's tap area takes outside its own line, on the side with no other name.
const OUTSIDE = MIN_TOUCH_TARGET - NAME_HEIGHT - LINE_ROOM;

/**
 * A phone row's line: what it is, then who or what. All lines are one height, whether or not the
 * name is a link. A name's tap area is taller than its line: it grows up from the first line and
 * down from the second, so two names never share a spot.
 */
export const Line = styled('div')(({ theme }) => ({
  display: 'grid',
  gridTemplateColumns: `${TERM_WIDTH}px minmax(0, 1fr)`,
  alignItems: 'center',
  columnGap: theme.maker.space.xs,
  gridAutoRows: `minmax(${NAME_HEIGHT}px, auto)`,
  paddingBlock: LINE_ROOM,
  '& a': {
    position: 'relative',
    minHeight: NAME_HEIGHT,
    '&::after': {
      content: '""',
      position: 'absolute',
      inset: `-${OUTSIDE}px 0 -${LINE_ROOM}px`,
    },
  },
  '& + & a::after': { inset: `-${LINE_ROOM}px 0 -${OUTSIDE}px` },
}));

/** The details of a phone row, in line with the names above. */
export const LineDetails = styled('div')(({ theme }) => ({
  paddingLeft: TERM_WIDTH + theme.maker.space.xs,
  minWidth: 0,
}));

export const RecordTime = styled('span')(({ theme }) => ({
  ...theme.typography.bodySm,
  flex: 'none',
  color: theme.maker.text.secondary,
}));
