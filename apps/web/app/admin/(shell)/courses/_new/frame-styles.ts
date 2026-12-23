'use client';

import { styled, type CSSObject, type Theme } from '@mui/material/styles';
import { SHORT_SCREEN } from '@open-lms/maker-ui';
import { desk } from '../_outline/desk';

const ROW = 60;
export const BAR_BOTTOM = 'max(24px, env(safe-area-inset-bottom))';
// Room a browser leaves around a focused control, so that no bar lies over it.
const CLEAR_OF_BAR = 100;
// At 400% zoom a bar that stays would leave no room to read.
export const TINY = '@media (max-width: 559.95px) and (max-height: 499.95px)';
export const SMALLEST = '@media (max-width: 360px)';

/** The padding the shell's page has on one side, which a bar takes back to reach the edge. */
const side = (at: 'left' | 'right', padding: number): string =>
  `max(${padding}px, env(safe-area-inset-${at}))`;
export const bleed = (padding: number): CSSObject => ({
  marginLeft: `calc(-1 * ${side('left', padding)})`,
  marginRight: `calc(-1 * ${side('right', padding)})`,
});

/** A bar that stays above the bottom of the window. The page's ground is no plain color. */
export const cardBar = (theme: Theme): CSSObject => ({
  position: 'sticky',
  bottom: theme.maker.space.sm,
  zIndex: 1,
  padding: '12px 16px',
  background: theme.maker.surface.card,
  border: `1px solid ${theme.maker.border.default}`,
  borderRadius: theme.maker.corner.container,
});

const PREVIEW = '[data-step="preview"]';

/**
 * Steps, body and buttons. The buttons end the page where there is room, stay at the bottom of a
 * phone and of the last step on a desk, and share one row at the top with the steps on a phone held
 * sideways.
 */
export const Frame = styled('div')(({ theme }) => {
  const { page, phoneBarHeight } = theme.maker.additive.shell;
  const { space } = theme.maker;
  return {
    display: 'grid',
    gap: space.xl,
    width: '100%',
    marginInline: 'auto',
    minWidth: 0,
    '&[data-step="details"]': { maxWidth: 820 },
    '&[data-step="content"]': { maxWidth: 920 },
    [`&${PREVIEW}`]: { maxWidth: 1100, [desk(theme)]: { marginBottom: space.sm - page.bottom } },
    [theme.breakpoints.down('sm')]: {
      gap: space.lg,
      gridTemplateRows: 'auto 1fr auto',
      // The bar reaches the screen's edges, so it takes back the page's own padding.
      minHeight: `calc(100dvh - ${page.phone.top + phoneBarHeight}px)`,
      marginBottom: -page.phone.bottom,
    },
    [SHORT_SCREEN]: {
      gridTemplateColumns: 'auto minmax(0, 1fr) auto',
      gridTemplateAreas: '"back steps next" "body body body"',
      columnGap: 0,
      rowGap: space.sm,
      maxWidth: 'none !important',
      width: 'auto',
      marginTop: -page.short.top,
      ...bleed(page.short.side),
    },
  };
});

const shortCell = (area: string, background: string): CSSObject => ({
  gridArea: area,
  position: 'sticky',
  top: 0,
  zIndex: 1,
  display: 'grid',
  alignItems: 'center',
  minHeight: ROW,
  paddingInline: 16,
  background,
});

export const StepsCell = styled('div')(({ theme }) => ({
  minWidth: 0,
  [SHORT_SCREEN]: {
    ...shortCell('steps', theme.maker.surface.card),
    justifyContent: 'center',
    '& > *': { width: 'min(300px, 100%)' },
  },
}));

export const Body = styled('div')(({ theme }) => {
  const { short } = theme.maker.additive.shell.page;
  return {
    display: 'grid',
    alignContent: 'start',
    gap: 20,
    minWidth: 0,
    '& :is(a, button, input, textarea)': { scrollMarginBlock: CLEAR_OF_BAR },
    // A place for a message still takes a gap while it is empty.
    [desk(theme)]: { [`${PREVIEW} > & > :empty`]: { position: 'absolute' } },
    [SHORT_SCREEN]: {
      gridArea: 'body',
      paddingLeft: side('left', short.side),
      paddingRight: side('right', short.side),
    },
  };
});

export const Buttons = styled('div')(({ theme }) => ({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: theme.maker.space.sm,
  minWidth: 0,
  paddingTop: theme.maker.space.md,
  [desk(theme)]: { [`${PREVIEW} > &`]: cardBar(theme) },
  [theme.breakpoints.down('sm')]: {
    position: 'sticky',
    bottom: 0,
    zIndex: 1,
    ...bleed(theme.maker.additive.shell.page.phone.side),
    padding: `14px 20px ${BAR_BOTTOM}`,
    background: theme.maker.surface.card,
    borderTop: `1px solid ${theme.maker.border.default}`,
  },
  [SMALLEST]: bleed(theme.maker.additive.shell.page.phone.sideSmall),
  [TINY]: { position: 'static' },
  [SHORT_SCREEN]: { display: 'contents' },
}));

export const BackCell = styled('div')(({ theme }) => ({
  [SHORT_SCREEN]: {
    ...shortCell('back', theme.maker.surface.card),
    paddingLeft: side('left', 16),
  },
}));

export const NextCell = styled('div')(({ theme }) => ({
  display: 'flex',
  gap: theme.maker.space.sm,
  [theme.breakpoints.down('sm')]: { flex: 1, '& > button': { flex: 1, paddingInline: 10 } },
  [SHORT_SCREEN]: {
    ...shortCell('next', theme.maker.surface.card),
    display: 'flex',
    paddingRight: side('right', 16),
  },
}));

/** A word that gives its place to a shorter one where two buttons share a phone's width. */
export const Full = styled('span')({
  '@media (max-width: 389.95px)': { display: 'none' },
  [SHORT_SCREEN]: { display: 'none' },
});
export const Short = styled('span')({
  display: 'none',
  '@media (max-width: 389.95px)': { display: 'inline' },
  [SHORT_SCREEN]: { display: 'inline' },
});

/** "Back" beside two other buttons: on a phone only its arrow has room, and it keeps its name. */
export const BackWord = styled('span')(({ theme }) => ({
  [theme.breakpoints.down('sm')]: {
    position: 'absolute',
    width: 1,
    height: 1,
    overflow: 'hidden',
    clipPath: 'inset(50%)',
    whiteSpace: 'nowrap',
  },
}));
