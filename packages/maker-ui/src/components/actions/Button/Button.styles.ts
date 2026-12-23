import { styled } from '@mui/material/styles';
import type { CSSObject, Theme } from '@mui/material/styles';
import { focusRing, quick, resetButton, touchTarget } from '../../internal';
import { actionPaints, actionStates, ghostDisabled } from './Button.paint';
import type { ButtonEdge, ButtonSize, ButtonVariant } from './Button.types';

interface RootProps {
  variant: ButtonVariant;
  size: ButtonSize;
  fullWidth: boolean;
  edge?: ButtonEdge;
}

const TYPE_ROLE = { sm: 'buttonSm', md: 'buttonMd', lg: 'buttonLg' } as const;
const CORNER = { sm: 'controlSm', md: 'controlMd', lg: 'controlLg' } as const;
const STYLE_PROPS: readonly string[] = ['variant', 'size', 'fullWidth', 'edge'];

/** Corner radius for a control size. */
export function controlCorner(theme: Theme, size: ButtonSize): number {
  return theme.maker.corner[CORNER[size]];
}

function sizeStyles(theme: Theme, size: ButtonSize): CSSObject {
  const { controlHeight, controlPaddingX } = theme.maker;
  return {
    ...theme.typography[TYPE_ROLE[size]],
    height: controlHeight[size],
    padding: `0 ${controlPaddingX[size] - theme.maker.borderWidth.default}px`,
    borderRadius: controlCorner(theme, size),
    ...touchTarget(controlHeight[size]),
  };
}

/** The space between the button's edge and its label: padding plus border, per variant. */
function inlineInset(theme: Theme, variant: ButtonVariant, size: ButtonSize): number {
  const { space, controlPaddingX, borderWidth } = theme.maker;
  return variant === 'tertiary' ? space.sm - 2 + borderWidth.default : controlPaddingX[size];
}

/** `edge`: a negative margin of that inset, so the label sits on the text edge beside it. */
function edgeStyles(theme: Theme, variant: ButtonVariant, size: ButtonSize, edge?: ButtonEdge) {
  if (!edge) {
    return {};
  }
  const side = edge === 'start' ? 'marginInlineStart' : 'marginInlineEnd';
  return { [side]: -inlineInset(theme, variant, size) };
}

/** Shared action chrome: reset, layout, transition, focus ring, busy cursor. */
export function actionBase(theme: Theme): CSSObject {
  return {
    ...resetButton,
    boxSizing: 'border-box',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    gap: theme.maker.space.xs,
    border: `${theme.maker.borderWidth.default}px solid transparent`,
    whiteSpace: 'nowrap',
    maxWidth: '100%',
    transition: quick(theme, ['background-color', 'box-shadow', 'color']),
    '&:focus-visible': focusRing(theme),
    '&[aria-busy="true"]': { cursor: 'progress' },
  };
}

export const ButtonRoot = styled('button', {
  shouldForwardProp: (prop) => !STYLE_PROPS.includes(String(prop)),
})<RootProps>(({ theme, variant, size, fullWidth, edge }) => ({
  ...actionBase(theme),
  ...sizeStyles(theme, size),
  ...actionStates(theme, actionPaints(theme, variant)),
  ...(variant === 'tertiary'
    ? { paddingInline: theme.maker.space.sm - 2, ...ghostDisabled(theme) }
    : {}),
  ...(fullWidth ? { width: '100%' } : {}),
  ...edgeStyles(theme, variant, size, edge),
}));

// The label hides what is too long, so it needs room for letters that hang below the line.
export const ButtonLabel = styled('span')({
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  paddingBlock: '0.2em',
  marginBlock: '-0.2em',
});
