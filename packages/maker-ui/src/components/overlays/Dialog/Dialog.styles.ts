import { styled } from '@mui/material/styles';
import type { CSSObject, Theme } from '@mui/material/styles';
import { phoneAction } from '../../internal';
import { SHORT_SCREEN } from '../../../theme/tokens/additive/breakpoints';
import { OverlayFoot, OverlayRoot, overlayMotion, panelSurface } from '../shared/overlay.styles';
import type { DialogPhone, DialogSize } from './Dialog.types';

const SHEET_CORNER = 22;
const SHORT_ROW = 56;
const HEAD_ROW = 60;
/** One part of the dialog, as `OverlayHeader` and `OverlayContent` name them. */
const part = (name: string): string => `& [data-overlay="${name}"]`;
const safe = (side: 'top' | 'right' | 'bottom' | 'left', least: number): string =>
  `max(${least}px, env(safe-area-inset-${side}, 0px))`;

export const DialogRoot = styled(OverlayRoot)(({ theme }) => ({
  placeItems: 'center',
  padding: theme.maker.additive.overlay.viewportGap,
  [theme.breakpoints.down('sm')]: {
    padding: 0,
    placeItems: 'stretch',
    '&[data-phone="sheet"]': { placeItems: 'end stretch' },
  },
  [SHORT_SCREEN]: { '&[data-phone="full"]': { padding: 0, placeItems: 'stretch' } },
}));

/** Phone, a dialog to fill in: the whole screen, its buttons along the bottom. */
function phoneFull(theme: Theme): CSSObject {
  const { space } = theme.maker;
  return {
    width: '100%',
    height: '100dvh',
    maxHeight: '100dvh',
    borderRadius: 0,
    gap: space.md,
    padding: `${safe('top', space.xs)} ${space.md}px ${safe('bottom', space.md - 2)}`,
    // The close button is level with the title, however long the text under it.
    [part('head')]: { minHeight: HEAD_ROW - space.xs },
    [part('title')]: {
      display: 'flex',
      alignItems: 'center',
      minHeight: theme.maker.controlHeight.sm,
    },
    '&[data-dividers]': dividedSections(theme, space.md),
  };
}

/** Phone, a dialog that only asks: a sheet from the bottom edge, as tall as it needs. */
function phoneSheet(theme: Theme): CSSObject {
  const { space } = theme.maker;
  return {
    width: '100%',
    maxHeight: '100dvh',
    borderRadius: `${SHEET_CORNER}px ${SHEET_CORNER}px 0 0`,
    gap: space.md,
    padding: `28px 20px ${safe('bottom', space.lg)}`,
    '@media (max-width: 360px)': { paddingLeft: space.md, paddingRight: space.md },
  };
}

/**
 * A phone on its side: title and buttons share one row, so the body keeps most of a 390px
 * screen. The head's parts take their own places in the grid; the markup and Tab order stay.
 */
function shortFull(theme: Theme): CSSObject {
  const { space } = theme.maker;
  return {
    width: '100%',
    height: '100dvh',
    maxHeight: '100dvh',
    borderRadius: 0,
    gridTemplate: `
      "title tools close foot" minmax(${SHORT_ROW}px, auto)
      "about about about about" auto
      "body body body body" minmax(0, 1fr) / minmax(0, 1fr) auto auto auto`,
    alignItems: 'center',
    gap: `0 ${space.xs}px`,
    padding: `0 ${safe('right', space.lg)} ${safe('bottom', space.xs)} ${safe('left', space.lg)}`,
    [`${part('head')}, ${part('heading')}`]: { display: 'contents' },
    [part('title')]: { gridArea: 'title' },
    [part('about')]: { gridArea: 'about', paddingBottom: space.sm },
    [part('tools')]: { gridArea: 'tools' },
    [part('close')]: { gridArea: 'close' },
    // Cancel is beside the title here, so a second way to close would only take its room.
    '&:has([data-overlay="foot"] > :nth-child(2)) [data-overlay="close"]': { display: 'none' },
    [part('body')]: { gridArea: 'body', alignSelf: 'stretch' },
    [part('foot')]: { gridArea: 'foot', flexWrap: 'nowrap' },
    '&[data-dividers]': {
      padding: `0 ${safe('right', space.lg)} ${safe('bottom', space.xs)} ${safe('left', space.lg)}`,
      '& > :nth-child(n)': { border: 0, margin: 0, padding: space.xxs },
    },
  };
}

// v14 `dialog` / `.dlg`: 16px corners, 24px padding, 20px gap; body scrolls, head and foot stay.
export const DialogPanel = styled('div', {
  shouldForwardProp: (prop) => !['size', 'maxHeight', 'phone'].includes(String(prop)),
})<{ size: DialogSize; phone: DialogPhone; maxHeight?: number }>((props) => {
  const { theme, size, phone, maxHeight } = props;
  const { space, corner, additive } = theme.maker;
  const { viewportGap: gap, askWidth, dialogWidth } = additive.overlay;
  const fit = `calc(100dvh - ${gap * 2}px)`;
  return {
    ...panelSurface(theme),
    width: `min(${phone === 'sheet' && size === 'md' ? askWidth : dialogWidth[size]}px, 100%)`,
    maxHeight: maxHeight ? `min(${maxHeight}px, ${fit})` : fit,
    padding: space.lg,
    gap: space.lg - space.xxs,
    borderRadius: corner.container,
    '&[data-dividers]': dividedSections(theme, space.lg),
    ...overlayMotion(theme, {
      opacity: 0,
      transform: `translateY(${additive.motionExtras.rise}px)`,
    }),
    [theme.breakpoints.down('sm')]: phone === 'sheet' ? phoneSheet(theme) : phoneFull(theme),
    ...(phone === 'full' ? { [SHORT_SCREEN]: shortFull(theme) } : {}),
  };
});

// `dividers`: the panel's children are head, body and foot; each takes its own padding and the
// hairlines mark where the body scrolls (v15 `.pf-wizard` head, body and footer).
export const dividedSections = (theme: Theme, inset: number) => {
  const line = `1px solid ${theme.maker.border.default}`;
  return {
    padding: 0,
    gap: 0,
    '& > *': { paddingLeft: inset, paddingRight: inset },
    '& > :first-child': { paddingTop: inset, paddingBottom: inset - 4, borderBottom: line },
    '& > :nth-child(2)': { margin: 0, paddingTop: inset - 4, paddingBottom: inset },
    '& > :nth-child(3)': { paddingTop: inset - 8, paddingBottom: inset - 8, borderTop: line },
  };
};

// Phone, filling in: Cancel keeps its width and the main button takes the rest. Phone, asking:
// both fill the width, the action over the way out.
export const DialogFoot = styled(OverlayFoot)(({ theme }) => ({
  [theme.breakpoints.down('sm')]: {
    flexWrap: 'nowrap',
    // `&&`: over the button's own size, whichever of the two styles is added to the page first.
    '&& > *': phoneAction(theme),
    '& > :last-child': { flex: '1 1 auto' },
    '[data-phone="sheet"] &': {
      flexDirection: 'column-reverse',
      '& > *': { flex: 'none', width: '100%' },
    },
  },
}));
