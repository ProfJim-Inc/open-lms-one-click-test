import Popper from '@mui/material/Popper';
import { styled } from '@mui/material/styles';
import { quick, resetButton } from '../../internal';

// Above dialogs and drawers, so a row menu inside a drawer still shows.
export const MenuPopper = styled(Popper)(({ theme }) => ({
  zIndex: theme.zIndex.modal + 1,
}));

// v14 `.menu`: paper-50, line edge, 12px corners, overlay shadow, 4px pad, 2px gap.
export const MenuPaper = styled('div')(({ theme }) => {
  const { surface, border, corner, shadows, space, additive } = theme.maker;
  return {
    boxSizing: 'border-box',
    minWidth: additive.overlay.menuMinWidth,
    maxWidth: `calc(100vw - ${additive.overlay.viewportGap * 2}px)`,
    maxHeight: `min(420px, calc(100dvh - ${additive.overlay.viewportGap * 2}px))`,
    overflowY: 'auto',
    padding: space.xxs,
    background: surface.overlay,
    border: `1px solid ${border.default}`,
    borderRadius: corner.overlay,
    boxShadow: shadows.overlay,
    color: theme.maker.text.primary,
  };
});

// A long title (an email) wraps inside the cap instead of stretching the menu.
const HEADER_MAX_WIDTH = 280;

export const MenuHeader = styled('div')(({ theme }) => {
  const { space, border, text } = theme.maker;
  return {
    maxWidth: HEADER_MAX_WIDTH,
    padding: `${space.xs + 2}px ${space.sm}px ${space.xs}px`,
    borderBottom: `1px solid ${border.default}`,
    marginBottom: space.xxs,
    overflowWrap: 'anywhere',
    '& b': { ...theme.typography.label, display: 'block' },
    '& small': { ...theme.typography.caption, display: 'block', color: text.secondary },
  };
});

export const MenuList = styled('div')(({ theme }) => ({
  display: 'grid',
  gap: 2,
  outline: 'none',
  '&:focus-visible': { boxShadow: theme.maker.ring.focused },
}));

// v14 `.menu button`: 40px rows, 8px corners, gold hover wash, inset teal focus ring.
export const MenuRow = styled('button')(({ theme }) => {
  const { controlHeight, space, corner, text, input, border, status, focusRing } = theme.maker;
  return {
    ...resetButton,
    ...theme.typography.bodySm,
    boxSizing: 'border-box',
    display: 'flex',
    alignItems: 'center',
    gap: space.sm,
    width: '100%',
    height: controlHeight.md,
    padding: `0 ${space.sm}px`,
    borderRadius: corner.default,
    textAlign: 'left',
    whiteSpace: 'nowrap',
    transition: quick(theme, ['background']),
    '& svg': { flex: 'none', color: text.secondary },
    // The focused row is washed only in keyboard mode: a clicked-open menu focuses its first row,
    // which must not look hovered.
    '&:hover, [data-keyboard] > &:focus': { background: input.color.optionHover },
    '&:focus-visible': {
      outline: `${focusRing.width}px solid ${border.focused}`,
      outlineOffset: -focusRing.width,
    },
    '&[data-danger="true"], &[data-danger="true"] svg': { color: status.error.fg },
    '&[aria-disabled="true"]': { color: input.color.disabledText, cursor: 'default' },
    '&[aria-disabled="true"]:hover': { background: 'none' },
    '&[aria-disabled="true"] svg': { color: 'inherit' },
    '&[data-hint="true"]': {
      height: 'auto',
      minHeight: controlHeight.md,
      padding: `${space.xs}px ${space.sm}px`,
    },
  };
});

// A row with a hint grows to two lines: the label, then the caption under it.
export const MenuRowText = styled('span')(({ theme }) => ({
  display: 'grid',
  minWidth: 0,
  '& small': {
    ...theme.typography.caption,
    color: theme.maker.text.secondary,
    whiteSpace: 'normal',
  },
}));

// Plain text row: as tall as an item, label weight, no hover or focus.
export const MenuLabel = styled('div')(({ theme }) => ({
  ...theme.typography.label,
  display: 'flex',
  alignItems: 'center',
  minHeight: theme.maker.controlHeight.md,
  padding: `0 ${theme.maker.space.sm}px`,
  color: theme.maker.text.primary,
}));

export const MenuSeparator = styled('div')(({ theme }) => ({
  height: 1,
  margin: `${theme.maker.space.xxs}px 0`,
  background: theme.maker.border.default,
}));
