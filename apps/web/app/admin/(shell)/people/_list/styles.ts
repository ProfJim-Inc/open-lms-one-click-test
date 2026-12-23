'use client';

import { styled } from '@mui/material/styles';
import { Meter } from '@open-lms/maker-ui';
import { EmailLine, WideOnly } from '../../../_list/styles';

export * from '../../../_list/styles';

// As wide as a name or an email needs; a field across the whole page reads as the page's subject.
const SEARCH_WIDTH = 360;
// Room for every role side by side on one line, with a search beside them that is still of use.
const ROOM_FOR_ROLES = '@container page (min-width: 1060px)';

/**
 * Search on its own row, then the filters. Once there is room for both they share a row from
 * the start, the search at a fixed measure and the filters right after it.
 */
export const Toolbar = styled('div')(({ theme }) => ({
  display: 'grid',
  gap: theme.maker.space.sm,
  minWidth: 0,
  '@container page (min-width: 720px)': {
    gridTemplateColumns: `minmax(0, ${SEARCH_WIDTH}px) auto`,
    justifyContent: 'start',
    alignItems: 'start',
  },
  // The roles take the line they need, and the search what is left of it.
  [ROOM_FOR_ROLES]: { gridTemplateColumns: `minmax(0, ${SEARCH_WIDTH}px) max-content` },
}));

/** A status with a second line under it: when an invite went out. At the end of its row. */
export const StatusStack = styled('div')(({ theme }) => ({
  display: 'grid',
  justifyItems: 'end',
  gap: theme.maker.space.xxs,
  minWidth: 0,
}));

// A tablet held upright: the team goes under the role, so the other columns keep their room.
const UPRIGHT_TABLE = '@container page (max-width: 719.95px)';
const UNDER_DESKTOP = '@container page (max-width: 999.95px)';
// The number stays and the bar goes.
const NARROWEST = '@container page (max-width: 319.95px)';
const TEAM_COLUMN = 2;

export const PeopleTable = styled(WideOnly)(({ theme }) => ({
  [UNDER_DESKTOP]: { '& th, & td': { paddingInline: theme.maker.space.xs } },
  // A long name next to a long team keeps room for a few words on each line.
  '& tr > :first-of-type > div': { minWidth: 170 },
  [UPRIGHT_TABLE]: {
    [`& tr > :nth-of-type(${TEAM_COLUMN}), & col:nth-of-type(${TEAM_COLUMN})`]: { display: 'none' },
  },
}));

export const EmailUnderName = styled(EmailLine)({
  [UPRIGHT_TABLE]: {
    display: '-webkit-box',
    WebkitBoxOrient: 'vertical',
    WebkitLineClamp: 2,
    whiteSpace: 'normal',
    overflowWrap: 'anywhere',
  },
});

/** As wide as its longest word, up to a limit; a word longer than that is broken. */
export const TeamNames = styled('span')({
  display: 'inline-block',
  maxWidth: 200,
  overflowWrap: 'break-word',
  [UNDER_DESKTOP]: { maxWidth: 130 },
});

export const TeamUnderRole = styled('div')(({ theme }) => ({
  display: 'none',
  color: theme.maker.text.secondary,
  [UPRIGHT_TABLE]: { display: 'block' },
}));

export const AndTeam = styled('span')({
  display: 'none',
  [UPRIGHT_TABLE]: { display: 'inline' },
});

/** A bar and the number it draws. */
export const Share = styled('span')(({ theme }) => ({
  display: 'flex',
  alignItems: 'center',
  gap: theme.maker.space.xs,
  minWidth: 0,
}));

export const ShareBar = styled(Meter)({
  flex: '1 1 0',
  minWidth: 16,
  [NARROWEST]: { display: 'none' },
});

export const ShareText = styled('span')({
  flex: 'none',
  position: 'relative',
  fontVariantNumeric: 'tabular-nums',
  whiteSpace: 'nowrap',
});

export const Day = styled('span')(({ theme }) => ({
  ...theme.typography.bodySm,
  color: theme.maker.text.secondary,
  whiteSpace: 'nowrap',
}));

/** On a phone row: how far their courses are. As wide in every row, so the bars line up. */
export const RowCourses = styled('span')(({ theme }) => ({
  ...theme.typography.bodySm,
  width: 108,
}));

/** A phone row and, beside its link, the menu for what else can be done with it. */
export const RowWithActions = styled('div')(({ theme }) => ({
  display: 'flex',
  alignItems: 'center',
  minWidth: 0,
  '& > a': { flex: 1 },
  '& > button': { flex: 'none', marginRight: theme.maker.space.xs },
}));

export const Filters = styled('div')(({ theme }) => ({
  display: 'grid',
  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
  alignItems: 'center',
  gap: theme.maker.space.xs,
  minWidth: 0,
  '@container page (min-width: 720px)': { gridTemplateColumns: 'repeat(2, 160px)' },
  [ROOM_FOR_ROLES]: { gridTemplateColumns: 'auto 160px', gap: theme.maker.space.sm },
}));

// The roles are five choices: side by side when they fit beside the search, a list when not.
// Both are in the page and the width decides, so the first paint is right.
export const RoleChoices = styled('div')({
  display: 'none',
  [ROOM_FOR_ROLES]: { display: 'block' },
});

export const RoleSelect = styled('div')({
  minWidth: 0,
  [ROOM_FOR_ROLES]: { display: 'none' },
});
