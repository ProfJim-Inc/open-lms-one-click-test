import { styled } from '@mui/material/styles';
import { focusRing, quick, resetButton } from '../../internal';
import { railRoom, railSpace } from './railRoom';

export const SHELL_HEIGHT = 'var(--maker-shell-height, 100dvh)';

// Grid cell holding the sticky panel inside the 16px frame.
export const SidebarCell = styled('div')(({ theme }) => ({
  gridArea: 'side',
  padding: theme.maker.additive.shell.frame,
  boxSizing: 'border-box',
  minWidth: 0,
}));

// v14 `.rail`: teal panel, 16px radius, rail shadow; the full sidebar widens it.
export const SidebarPanel = styled('div')(({ theme }) => {
  const { rail, corner, space, additive } = theme.maker;
  const { frame } = additive.shell;
  return {
    position: 'sticky',
    top: frame,
    display: 'flex',
    flexDirection: 'column',
    height: `calc(${SHELL_HEIGHT} - ${frame * 2}px)`,
    padding: `${space.lg}px ${space.sm}px`,
    boxSizing: 'border-box',
    borderRadius: corner.container,
    background: rail.bg,
    boxShadow: rail.raisedShadow,
    color: additive.shell.onRail,
    '&[data-layout="rail"]': { alignItems: 'center', padding: `${space.lg}px ${space.xs}px` },
    // v14 `.rail.flyout`: over the page, with square right corners beside an open flyout.
    '&:has([data-section-flyout])': {
      zIndex: theme.zIndex.appBar,
      borderTopRightRadius: 0,
      borderBottomRightRadius: 0,
    },
    // On a low window the padding above gives way too.
    '&&[data-layout="rail"]': {
      ...railRoom(SHELL_HEIGHT),
      paddingBlock: railSpace(space.xs - 2, space.lg),
    },
  };
});

export const BrandSlot = styled('div')(({ theme }) => ({
  display: 'flex',
  alignItems: 'center',
  minHeight: 44,
  padding: `0 ${theme.maker.space.xs}px`,
  '[data-layout="rail"] > &': { justifyContent: 'center', padding: 0 },
}));

// On a low window the rules move closer to the brand and the account. The side of the list keeps
// its room, so an arrow there stays a target of 24px that covers nothing.
const Rule = styled('div')(({ theme }) => {
  const { space, rail } = theme.maker;
  return {
    flex: 'none',
    alignSelf: 'stretch',
    height: 1,
    marginTop: space.lg,
    marginBottom: space.md,
    marginInline: space.xs,
    background: rail.separator,
    '[data-layout="rail"] > &': { alignSelf: 'center', width: 40, marginInline: 0 },
  };
});

export const BrandSeparator = styled(Rule)(({ theme }) => ({
  '[data-layout="rail"] > &': { marginTop: railSpace(theme.maker.space.xs, theme.maker.space.lg) },
}));

export const FootSeparator = styled(Rule)(({ theme }) => ({
  '[data-layout="rail"] > &': {
    marginBottom: railSpace(theme.maker.space.xxs, theme.maker.space.md),
  },
}));

// v14 `.rail .foot`: the account under a rule at the bottom of the panel.
export const FootSlot = styled('div')(({ theme }) => ({
  display: 'flex',
  flex: 'none',
  alignItems: 'center',
  padding: `0 ${theme.maker.space.xs}px`,
  '[data-layout="rail"] > &': { justifyContent: 'center', padding: 0 },
}));

// The arrows hang outside this frame, in the gaps a rule or the panel's padding leaves round the list.
export const ScrollFrame = styled('div')({
  position: 'relative',
  display: 'flex',
  flex: '1 1 auto',
  flexDirection: 'column',
  minHeight: 0,
  width: '100%',
});

// Nav scrolls inside the panel when the list is taller than the viewport.
export const ScrollArea = styled('div')({
  flex: '1 1 auto',
  minHeight: 0,
  overflowY: 'auto',
  overscrollBehavior: 'contain',
  scrollbarWidth: 'none',
  '[data-layout="rail"] &': { display: 'flex', flexDirection: 'column' },
});

// Maker's rail arrows. Each is a 24px strip past the list's edge with its chevron against the list,
// so it takes no room, covers no item and fits the 16px under the brand rule.
export const ScrollArrow = styled('button')(({ theme }) => {
  const { rail, additive, space } = theme.maker;
  return {
    ...resetButton,
    position: 'absolute',
    insetInline: 0,
    display: 'grid',
    justifyItems: 'center',
    height: space.lg,
    color: rail.label,
    '&:hover': { color: additive.shell.onRail },
    '&[data-direction="up"]': {
      bottom: '100%',
      alignItems: 'end',
      '& svg': { transform: 'rotate(180deg)' },
    },
    '&[data-direction="down"]': { top: '100%', alignItems: 'start' },
  };
});

// v14 `.tilebtn`: translucent tile button on teal (menu and close).
export const TileButton = styled('button')(({ theme }) => {
  const { rail, corner, additive } = theme.maker;
  return {
    ...resetButton,
    display: 'grid',
    placeItems: 'center',
    flex: 'none',
    width: 36,
    height: 36,
    borderRadius: corner.controlSm,
    background: rail.tile,
    color: additive.shell.onRail,
    transition: quick(theme, ['background-color']),
    '&:hover': { background: rail.tileHover },
    '&:active': { background: rail.tilePressed },
    '&:focus-visible': focusRing(theme, 'onDark'),
    '[data-layout="phone"] &': {
      width: 44,
      height: 44,
      // Inside the tile: the landscape bar is only 4px taller than it.
      '&:focus-visible': { outlineOffset: -4 },
    },
  };
});
