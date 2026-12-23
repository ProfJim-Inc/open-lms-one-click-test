import { styled } from '@mui/material/styles';
import type { CSSObject, Theme } from '@mui/material/styles';
import type { PageGridKind } from './PageGrid.types';

const ONE = 'minmax(0, 1fr)';

// v14 `.wrap`, `.stats` and `.split` grids.
const KINDS: Record<PageGridKind, (theme: Theme) => CSSObject> = {
  stack: (theme) => ({
    gridTemplateColumns: ONE,
    gap: theme.maker.space.xl,
    [theme.breakpoints.down('md')]: { gap: theme.maker.space.lg },
  }),
  stats: (theme) => ({
    gridTemplateColumns: `repeat(4, ${ONE})`,
    gap: theme.maker.space.md,
    [theme.breakpoints.down('lg')]: { gridTemplateColumns: `repeat(2, ${ONE})` },
  }),
  split: (theme) => ({
    gridTemplateColumns: 'minmax(0, 1.55fr) minmax(0, 1fr)',
    gap: theme.maker.space.md,
    [theme.breakpoints.down('xl')]: { gridTemplateColumns: ONE },
  }),
};

const kindRules = (theme: Theme): CSSObject =>
  Object.fromEntries(
    Object.entries(KINDS).map(([kind, rules]) => [`&[data-kind="${kind}"]`, rules(theme)]),
  );

export const GridRoot = styled('div')(({ theme }) => ({
  display: 'grid',
  minWidth: 0,
  margin: 0,
  padding: 0,
  listStyle: 'none',
  ...kindRules(theme),
}));
