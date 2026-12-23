import { styled } from '@mui/material/styles';
import type { CSSObject, Theme } from '@mui/material/styles';
import { focusRing, quick, visuallyHidden } from '../../internal';
import { railSpace } from './railRoom';

const RAIL = '[data-layout="rail"] &';
const DRAWER = '[data-drawer] &';
// The current page's link, or a section holding it.
const CURRENT = '[aria-current="page"] > &, [data-active="true"] > &';
const BORDER_BOX = 'border-box';

// v14 `.dest` row in the full sidebar; `.item` column (tile over label) in the rail.
export function navRowStyles({ theme }: { theme: Theme }): CSSObject {
  const { rail, corner, space, additive } = theme.maker;
  return {
    ...theme.typography.bodySm,
    position: 'relative',
    display: 'flex',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 44,
    padding: `${space.xxs + 2}px ${space.xs}px`,
    boxSizing: BORDER_BOX,
    borderRadius: corner.controlLg,
    color: additive.shell.onRail,
    textDecoration: 'none',
    cursor: 'pointer',
    transition: quick(theme, ['background-color']),
    '&:hover': { background: rail.tile },
    '&[aria-current="page"]': { background: rail.tile, fontWeight: 500 },
    '&:focus-visible': { ...focusRing(theme, 'onDark'), outlineOffset: -2 },
    [DRAWER]: { ...theme.typography.body, minHeight: additive.shell.drawerRowHeight },
    [RAIL]: {
      flexDirection: 'column',
      gap: railSpace(2, space.xxs),
      width: additive.shell.railItemWidth,
      padding: `${railSpace(2, space.xs)} 0`,
      fontSize: additive.shell.railLabel.fontSize,
      lineHeight: additive.shell.railLabel.lineHeight,
      textAlign: 'center',
      // In the rail only the tile answers the pointer; the plate marks the current page.
      '&:hover:not([aria-current="page"], [data-active="true"])': { background: 'transparent' },
    },
  };
}

export const LinkRoot = styled('a')(navRowStyles);

export const LinkTile = styled('span')(({ theme }) => {
  const { rail, corner, iconSize } = theme.maker;
  return {
    display: 'grid',
    placeItems: 'center',
    flex: 'none',
    width: 32,
    height: 32,
    borderRadius: corner.controlSm,
    background: rail.tile,
    transition: quick(theme, ['background-color', 'box-shadow']),
    '& svg': { width: iconSize.sm, height: iconSize.sm },
    [RAIL]: { width: railSpace(24, 32), height: railSpace(24, 32) },
    '[data-drawer] & svg': { width: 22, height: 22 },
    // A bare `:hover > &` compiles to the tile hovering itself, so the link is named with `*`.
    '*:hover > &': { background: rail.tileHover },
    '*:active > &': { background: rail.tilePressed },
    [CURRENT]: { background: rail.tileSelected, boxShadow: rail.tileSelectedShadow },
    '[aria-current="page"]:hover > &': { background: rail.tileSelectedHover },
  };
});

export const LinkLabel = styled('span')({
  flex: '1 1 auto',
  minWidth: 0,
  overflowWrap: 'anywhere',
  [RAIL]: { flex: 'none', maxWidth: '100%' },
});

// v14 `.tilebtn .badge`: gold pill, ringed in the rail colour when it sits on the tile.
export const LinkBadge = styled('span')(({ theme }) => {
  const { scale, rail, corner, space, additive } = theme.maker;
  const { size, fontSize } = additive.shell.badge;
  return {
    flex: 'none',
    minWidth: size,
    height: size,
    padding: `0 ${space.xxs + 1}px`,
    boxSizing: BORDER_BOX,
    borderRadius: corner.pill,
    background: scale.gold['400'],
    color: scale.teal['900'],
    fontSize,
    fontWeight: 600,
    lineHeight: `${size}px`,
    textAlign: 'center',
    fontVariantNumeric: 'tabular-nums',
    [RAIL]: {
      position: 'absolute',
      top: 2,
      left: `calc(50% + ${space.xs}px)`,
      boxShadow: `0 0 0 2px ${rail.bg}`,
    },
  };
});

// v14 `.item .dot`: a 12px gold dot ringed in the rail colour at the tile's corner.
export const LinkDot = styled('span')(({ theme }) => {
  const { scale, rail, corner } = theme.maker;
  const DOT = 12;
  return {
    flex: 'none',
    width: DOT,
    height: DOT,
    boxSizing: BORDER_BOX,
    borderRadius: corner.pill,
    background: scale.gold['400'],
    border: `2px solid ${rail.bg}`,
    [RAIL]: { position: 'absolute', top: 5, left: 'calc(50% + 7px)' },
  };
});

export const HiddenText = styled('span')(visuallyHidden);
