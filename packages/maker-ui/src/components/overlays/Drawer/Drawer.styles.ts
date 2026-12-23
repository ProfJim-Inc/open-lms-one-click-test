import { styled } from '@mui/material/styles';
import { OverlayRoot, overlayMotion, panelSurface } from '../shared/overlay.styles';
import type { DrawerSide, DrawerWidth } from './Drawer.types';

// Non-modal drawers let clicks through to the page around the panel.
export const DrawerRoot = styled(OverlayRoot)({
  '&[data-modal="false"]': { pointerEvents: 'none' },
});

interface PanelProps {
  side: DrawerSide;
  width: DrawerWidth;
}

// v14 `.drawer`: full height, paper-50, 24/28/32 padding, 24px gap, slides in from its edge.
export const DrawerPanel = styled('div', {
  shouldForwardProp: (prop) => prop !== 'side' && prop !== 'width',
})<PanelProps>(({ theme, side, width }) => {
  const { space, additive } = theme.maker;
  const edge = side === 'right' ? 'right' : 'left';
  const inset = `max(${space.lg + space.xxs}px, env(safe-area-inset-${edge}, 0px))`;
  return {
    ...panelSurface(theme),
    position: 'absolute',
    top: 0,
    bottom: 0,
    [edge]: 0,
    width: `min(${additive.overlay.drawerWidth[width]}px, 100%)`,
    gap: space.lg,
    paddingTop: space.lg,
    paddingBottom: space.xl,
    paddingLeft: side === 'left' ? inset : space.lg + space.xxs,
    paddingRight: side === 'right' ? inset : space.lg + space.xxs,
    pointerEvents: 'auto',
    ...overlayMotion(theme, { transform: `translateX(${side === 'right' ? 100 : -100}%)` }),
    [theme.breakpoints.down('sm')]: {
      gap: space.md,
      paddingTop: `max(${space.md}px, env(safe-area-inset-top, 0px))`,
      paddingBottom: `max(${space.md}px, env(safe-area-inset-bottom, 0px))`,
      paddingLeft: space.md,
      paddingRight: space.md,
    },
  };
});
