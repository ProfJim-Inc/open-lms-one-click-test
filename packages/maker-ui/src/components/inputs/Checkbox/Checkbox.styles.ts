import { styled } from '@mui/material/styles';
import type { CSSObject, Theme } from '@mui/material/styles';
import { focusRing, quick } from '../../internal';

// The native input stays for keyboard, forms and indeterminate, but is invisible over the Maker box.
export const CheckboxInput = styled('input')({
  position: 'absolute',
  inset: 0,
  width: '100%',
  height: '100%',
  margin: 0,
  opacity: 0,
  cursor: 'inherit',
});

export const CheckboxControl = styled('span')(({ theme }) => ({
  position: 'relative',
  display: 'inline-grid',
  flex: 'none',
  width: theme.maker.iconSize.sm,
  height: theme.maker.iconSize.sm,
  marginTop: 1,
}));

function marked(theme: Theme): CSSObject {
  const { surface, text } = theme.maker;
  return { background: surface.selected, boxShadow: 'none', color: text.onAction };
}

function boxStates(theme: Theme): CSSObject {
  const { input, surface } = theme.maker;
  return {
    'input:hover + &': { background: input.color.fillHover },
    'input:checked + &, input:indeterminate + &': marked(theme),
    'input:focus-visible + &': {
      ...focusRing(theme),
      borderRadius: theme.maker.corner.checkboxFocus,
    },
    'input:disabled + &': {
      background: input.color.disabledFill,
      boxShadow: 'none',
      color: input.color.disabledText,
    },
    'input:disabled:checked + &, input:disabled:indeterminate + &': { background: surface.muted },
  };
}

export const CheckboxBox = styled('span')(({ theme }) => ({
  display: 'grid',
  placeItems: 'center',
  width: '100%',
  height: '100%',
  boxSizing: 'border-box',
  borderRadius: theme.maker.corner.checkbox,
  background: theme.maker.input.color.fill,
  boxShadow: `inset 0 0 0 1px ${theme.maker.border.input}`,
  color: 'transparent',
  pointerEvents: 'none',
  transition: quick(theme, ['background-color', 'box-shadow']),
  ...boxStates(theme),
}));
