import { styled } from '@mui/material/styles';
import { SHORT_SCREEN } from '../../../theme/tokens/additive/breakpoints';
import { safeSide } from './shellMedia';

const ENTER = 'makerDrawerIn';

// v14 `.scrim`.
export const DrawerScrim = styled('div')(({ theme }) => ({
  position: 'fixed',
  inset: 0,
  zIndex: theme.zIndex.drawer,
  background: theme.maker.surface.scrim,
}));

// Off-canvas teal panel from the left edge, the full sidebar's look. The list scrolls between a head
// and the account; a short screen puts the account in the head's row, so the list gets the rest.
export const DrawerPanel = styled('div')(({ theme }) => {
  const { rail, corner, space, motion, additive } = theme.maker;
  const { drawerWidth, drawerWidthShort } = additive.shell;
  const width = (wanted: number): string => `min(${wanted}px, calc(100vw - 56px))`;
  return {
    position: 'fixed',
    top: 0,
    bottom: 0,
    left: 0,
    zIndex: theme.zIndex.drawer,
    display: 'flex',
    flexDirection: 'column',
    gap: space.md,
    width: width(drawerWidth),
    padding: `calc(${space.sm}px + env(safe-area-inset-top)) ${space.sm}px max(${space.sm}px, env(safe-area-inset-bottom)) ${safeSide('left', space.sm)}`,
    boxSizing: 'border-box',
    overflow: 'hidden',
    borderRadius: `0 ${corner.container}px ${corner.container}px 0`,
    background: rail.bg,
    boxShadow: rail.raisedShadow,
    color: additive.shell.onRail,
    [`@keyframes ${ENTER}`]: { from: { transform: 'translateX(-100%)' } },
    '&[data-motion="on"]': {
      animation: `${ENTER} ${motion.duration.open}ms ${motion.easing.standard}`,
    },
    [SHORT_SCREEN]: {
      display: 'grid',
      gridTemplateColumns: 'auto minmax(0, 1fr) auto',
      gridTemplateRows: 'auto minmax(0, 1fr)',
      gridTemplateAreas: '"brand account close" "nav nav nav"',
      gap: `${space.xs}px ${space.sm}px`,
      width: width(drawerWidthShort),
    },
  };
});

export const DrawerHead = styled('div')(({ theme }) => ({
  display: 'flex',
  flex: 'none',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: theme.maker.space.sm,
  minHeight: 44,
  [SHORT_SCREEN]: {
    display: 'contents',
    '& > :first-of-type': { gridArea: 'brand' },
    '& > :last-child': { gridArea: 'close' },
  },
}));

export const DrawerNav = styled('div')({
  flex: '1 1 auto',
  minHeight: 0,
  overflowY: 'auto',
  overscrollBehavior: 'contain',
  [SHORT_SCREEN]: { gridArea: 'nav' },
});

export const DrawerAccount = styled('div')(({ theme }) => {
  const { space, rail } = theme.maker;
  return {
    display: 'flex',
    flex: 'none',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
    minWidth: 0,
    padding: `${space.sm}px ${space.xs}px 0`,
    borderTop: `1px solid ${rail.separator}`,
    [SHORT_SCREEN]: {
      gridArea: 'account',
      justifyContent: 'flex-end',
      padding: 0,
      borderTop: 0,
    },
  };
});
