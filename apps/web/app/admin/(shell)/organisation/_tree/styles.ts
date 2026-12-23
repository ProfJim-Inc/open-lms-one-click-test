'use client';

import { styled, type CSSObject } from '@mui/material/styles';
import { MIN_TOUCH_TARGET, touchArea } from '../../../_ui/touch';

const CHEVRON = 24;
const ROW_HEIGHT = 48;
const STEP = 16;

// Asked of the page's own width, because the shell takes more or less of the window.
const PHONE = '@container org (max-width: 559.95px)';
const UNDER_TWO_CARDS = '@container org (max-width: 719.95px)';
const NOT_SHORT = '@media (min-height: 500px)';

/**
 * Where the tree and the unit card take turns. A phone on its side has less width than two cards
 * would like, but so little height that they still work better side by side.
 */
export const whenNarrow = (styles: CSSObject): CSSObject => ({
  [PHONE]: styles,
  [NOT_SHORT]: { [UNDER_TWO_CARDS]: styles },
});

export const Page = styled('div')({ containerType: 'inline-size', containerName: 'org' });

/** The tree and the unit card: side by side, or one at a time on a phone. */
export const Columns = styled('div')(({ theme }) => ({
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1.3fr)',
  alignItems: 'start',
  gap: theme.maker.space.lg,
  minWidth: 0,
  ...whenNarrow({
    gridTemplateColumns: 'minmax(0, 1fr)',
    // The tree stays in the page, only hidden, so it is as it was on the way back.
    '&[data-showing="unit"] > [data-part="tree"]': { display: 'none' },
    '&[data-showing="tree"] > [data-part="unit"]': { display: 'none' },
  }),
}));

export const Part = styled('div')(({ theme }) => ({
  display: 'grid',
  gap: theme.maker.space.md,
  minWidth: 0,
}));

/**
 * The unit card stays in view beside a long tree, and scrolls by itself when it is taller than
 * the window. Where the card takes the tree's place, the page scrolls as it always did.
 */
export const UnitPart = styled(Part)(({ theme }) => {
  const { frame } = theme.maker.additive.shell;
  return {
    position: 'sticky',
    top: frame,
    maxHeight: `calc(100dvh - ${frame * 2}px)`,
    overflowY: 'auto',
    ...whenNarrow({ position: 'static', maxHeight: 'none', overflowY: 'visible' }),
  };
});

export const NarrowOnly = styled('div')({
  display: 'none',
  ...whenNarrow({ display: 'block' }),
});

export const Stack = styled('div')(({ theme }) => ({
  display: 'grid',
  gap: theme.maker.space.sm,
  minWidth: 0,
}));

/** Holds what someone typed, which can be one long word. */
export const Typed = styled('div')({ minWidth: 0, overflowWrap: 'anywhere' });

export const TreeBox = styled('div')({ minWidth: 0 });

// Deep units stop moving right, so a name always has room; the level is still read out, and the
// unit's card says where it sits.
function indentOf(level: number, { first, levels }: { first: number; levels: number }): number {
  return level === 1 ? 0 : first + (Math.min(level - 1, levels) - 1) * STEP;
}

export const RowBox = styled('div', { shouldForwardProp: (name) => name !== 'level' })<{
  level: number;
}>(({ theme, level }) => ({
  ...theme.typography.body,
  position: 'relative',
  display: 'flex',
  alignItems: 'center',
  gap: theme.maker.space.xs,
  minHeight: ROW_HEIGHT,
  paddingBlock: theme.maker.space.xs,
  // The wash reaches a little past the text, as in the design system's RowList.
  marginInline: -theme.maker.space.xs,
  paddingInlineStart: theme.maker.space.xs + indentOf(level, { first: 22, levels: 6 }),
  [UNDER_TWO_CARDS]: {
    paddingInlineStart: theme.maker.space.xs + indentOf(level, { first: 34, levels: 3 }),
  },
  paddingInlineEnd: theme.maker.space.md,
  borderRadius: theme.maker.corner.controlMd,
  color: level === 1 ? theme.maker.text.primary : theme.maker.scale.ink['700'],
  ...(level === 1 ? { fontWeight: theme.typography.fontWeightMedium } : {}),
  cursor: 'pointer',
  // Drawn on its own, so it stays straight between the rounded corners.
  '& + [role="treeitem"]::before': {
    content: '""',
    position: 'absolute',
    insetInline: theme.maker.space.xs,
    top: 0,
    borderTop: `1px solid ${theme.maker.border.default}`,
  },
  '&:hover': { background: theme.maker.surface.tertiaryHover },
  '&[aria-selected="true"]': {
    background: theme.maker.surface.selectedSubtle,
    color: theme.maker.text.primary,
    fontWeight: theme.typography.fontWeightBold,
  },
  '&:focus-visible': {
    outline: `2px solid ${theme.maker.border.focused}`,
    outlineOffset: -2,
  },
  '&[aria-disabled="true"]': { cursor: 'default', color: theme.maker.text.secondary },
  // The line hides around a washed row, as in RowList.
  [['&&&:hover', '&&&[aria-selected="true"]']
    .flatMap((washed) => [`${washed}::before`, `${washed} + [role="treeitem"]::before`])
    .join(', ')]: { display: 'none' },
}));

export const Chevron = styled('span')(({ theme }) => ({
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  flex: 'none',
  // Drawn narrow, so names line up near the card's edge; the hit area stays full size.
  width: CHEVRON,
  height: CHEVRON,
  ...touchArea(CHEVRON),
  color: theme.maker.text.secondary,
}));

export const RowName = styled('span')({ flex: 1, minWidth: 0, overflowWrap: 'anywhere' });

export const RowCount = styled('span')(({ theme }) => ({
  ...theme.typography.caption,
  position: 'relative',
  flex: 'none',
  color: theme.maker.text.secondary,
}));

export const ResultList = styled('ul')({ listStyle: 'none', margin: 0, padding: 0, minWidth: 0 });

export const ResultButton = styled('button')(({ theme }) => ({
  ...theme.typography.body,
  display: 'grid',
  gap: theme.maker.space.xxs,
  width: '100%',
  minHeight: MIN_TOUCH_TARGET,
  padding: theme.maker.space.xs,
  border: 0,
  borderRadius: theme.maker.corner.controlSm,
  background: 'none',
  color: theme.maker.text.primary,
  textAlign: 'start',
  overflowWrap: 'anywhere',
  cursor: 'pointer',
  '&:hover': { background: theme.maker.surface.tertiaryHover },
  '&:focus-visible': {
    outline: `2px solid ${theme.maker.border.focused}`,
    outlineOffset: -2,
  },
}));

export const Quiet = styled('span')(({ theme }) => ({
  ...theme.typography.caption,
  color: theme.maker.text.secondary,
}));
