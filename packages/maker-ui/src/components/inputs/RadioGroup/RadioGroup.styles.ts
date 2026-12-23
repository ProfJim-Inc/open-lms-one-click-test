import { styled } from '@mui/material/styles';
import type { CSSObject, Theme } from '@mui/material/styles';
import { focusRing, quick, resetButton } from '../../internal';

export const RadioList = styled('div')(({ theme }) => ({
  display: 'flex',
  flexDirection: 'column',
  gap: theme.maker.space.sm,
  minWidth: 0,
  '&[aria-orientation="horizontal"]': {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: theme.maker.space.lg,
  },
}));

export const RadioItem = styled('button')(({ theme }) => ({
  ...resetButton,
  display: 'inline-grid',
  gridTemplateColumns: 'auto minmax(0, 1fr)',
  columnGap: theme.maker.space.sm,
  alignItems: 'start',
  textAlign: 'start',
  minWidth: 0,
  borderRadius: theme.maker.corner.controlXs,
  '&:focus-visible': focusRing(theme),
  '&[aria-disabled="true"]': { cursor: 'default', color: theme.maker.text.disabled },
}));

function dotStates(theme: Theme): CSSObject {
  const { input, surface, text } = theme.maker;
  const size = theme.maker.iconSize.sm;
  return {
    // Hover never repaints a disabled radio, and a selected one darkens instead of washing out.
    ':not([aria-disabled="true"]):hover > &': { background: input.color.fillHover },
    '[aria-checked="true"] > &': { background: surface.selected, boxShadow: 'none' },
    '[aria-checked="true"]:not([aria-disabled="true"]):hover > &': {
      background: input.color.toggleOnHover,
    },
    '[aria-checked="true"] > &::after': { transform: 'scale(1)' },
    '&::after': {
      content: '""',
      width: size / 3,
      height: size / 3,
      borderRadius: '50%',
      background: text.onAction,
      transform: 'scale(0)',
      transition: quick(theme, ['transform']),
    },
    '[aria-disabled="true"] > &': { background: input.color.disabledFill, boxShadow: 'none' },
    '[aria-disabled="true"][aria-checked="true"] > &': { background: surface.muted },
  };
}

export const RadioDot = styled('span')(({ theme }) => ({
  display: 'grid',
  placeItems: 'center',
  flex: 'none',
  width: theme.maker.iconSize.sm,
  height: theme.maker.iconSize.sm,
  marginTop: 1,
  borderRadius: '50%',
  background: theme.maker.input.color.fill,
  boxShadow: `inset 0 0 0 1px ${theme.maker.border.input}`,
  transition: quick(theme, ['background-color']),
  ...dotStates(theme),
}));
