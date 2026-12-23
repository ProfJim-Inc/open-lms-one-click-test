import { styled } from '@mui/material/styles';
import type { CSSObject, Theme } from '@mui/material/styles';
import { touchTarget } from '../../internal';
import { actionPaints, actionStates, ghostDisabled } from '../Button/Button.paint';
import type { ActionPaints } from '../Button/Button.paint';
import { actionBase, controlCorner } from '../Button/Button.styles';
import type { ButtonSize } from '../Button';
import type { IconButtonVariant } from './IconButton.types';

interface RootProps {
  variant: IconButtonVariant;
  size: ButtonSize;
}

const STYLE_PROPS: readonly string[] = ['variant', 'size'];

// Toolbar icon (v14 `.ib`): icon ink at rest, gold wash on hover, inset on press.
function ghostPaints(theme: Theme): ActionPaints {
  const { input, text, shadows } = theme.maker;
  const base = { image: 'none', border: 'transparent', shadow: 'none' };
  return {
    rest: { ...base, bg: 'transparent', color: input.color.icon },
    hover: { ...base, bg: input.color.optionHover, color: text.primary },
    pressed: { ...base, bg: input.color.optionHover, color: text.primary, shadow: shadows.inset },
  };
}

function variantStyles(theme: Theme, variant: IconButtonVariant): CSSObject {
  if (variant !== 'ghost') {
    return actionStates(theme, actionPaints(theme, variant));
  }
  return { ...actionStates(theme, ghostPaints(theme)), ...ghostDisabled(theme) };
}

function sizeStyles(theme: Theme, size: ButtonSize): CSSObject {
  const side = theme.maker.controlHeight[size];
  return {
    width: side,
    height: side,
    padding: 0,
    borderRadius: controlCorner(theme, size),
    ...touchTarget(side),
  };
}

export const IconButtonRoot = styled('button', {
  shouldForwardProp: (prop) => !STYLE_PROPS.includes(String(prop)),
})<RootProps>(({ theme, variant, size }) => ({
  ...actionBase(theme),
  ...sizeStyles(theme, size),
  ...variantStyles(theme, variant),
}));
