import { styled } from '@mui/material/styles';
import { visuallyHidden } from '../../internal';
import { SHORT_SCREEN } from '../../../theme/tokens/additive/breakpoints';
import { railSpace } from './railRoom';

const RAIL = '[data-layout="rail"] &';

export const NavRoot = styled('nav')(({ theme }) => ({
  display: 'flex',
  flexDirection: 'column',
  gap: theme.maker.space.xxs,
  minHeight: 0,
  '&[data-layout="rail"]': {
    flex: '1 0 auto',
    alignItems: 'center',
    gap: railSpace(0, theme.maker.space.xxs),
  },
}));

export const GroupBlock = styled('div')({
  display: 'flex',
  flexDirection: 'column',
  width: '100%',
  [RAIL]: { flex: '1 0 auto', alignItems: 'center' },
});

// v14 `.eyebrow` in the sheet; the rail keeps it for assistive tech only.
export const GroupLabel = styled('p')(({ theme }) => {
  const { rail, space } = theme.maker;
  return {
    ...theme.typography.eyebrow,
    margin: 0,
    padding: `${space.sm}px ${space.xs}px ${space.xxs}px`,
    color: rail.label,
    [RAIL]: visuallyHidden,
  };
});

// v14 `.rdiv`: drawn between rail groups, and in the sidebar before unlabelled groups.
export const GroupSeparator = styled('div')(({ theme }) => {
  const { rail, space } = theme.maker;
  return {
    flex: 'none',
    height: 1,
    margin: `${space.xs}px ${space.xs}px ${space.sm}px`,
    background: rail.separator,
    '&[data-labelled="true"]': { display: 'none' },
    [RAIL]: { width: 40, margin: `${space.xs}px 0 ${space.sm}px` },
    '[data-layout="rail"] &[data-labelled="true"]': { display: 'block' },
  };
});

export const GroupList = styled('ul')(({ theme }) => ({
  display: 'flex',
  flexDirection: 'column',
  gap: theme.maker.space.xxs,
  width: '100%',
  margin: 0,
  padding: 0,
  listStyle: 'none',
  [RAIL]: {
    flex: '1 0 auto',
    alignItems: 'center',
    gap: railSpace(0, theme.maker.space.xxs),
  },
  // A full rail spreads over all the height it has, as in the LMS admin flow.
  '[data-layout="rail"] &[data-spread]': { justifyContent: 'space-between' },
  // Two columns, filled downwards, so a phone on its side shows every place without scrolling.
  [SHORT_SCREEN]: {
    '[data-drawer] &': {
      display: 'block',
      columnCount: 2,
      columnGap: theme.maker.space.xs,
      '& > li': { breakInside: 'avoid' },
    },
  },
}));
