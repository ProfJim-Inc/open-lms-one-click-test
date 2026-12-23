import { styled } from '@mui/material/styles';
import type { CSSObject, Theme } from '@mui/material/styles';
import {
  activeFilterLook,
  fieldHeight,
  fieldHoverState,
  fieldSurface,
  quick,
  resetButton,
  touchTarget,
} from '../../internal';
import type { SelectSize } from './option.types';

const STYLE_PROPS: readonly string[] = ['size'];

function triggerHeight(theme: Theme, size: SelectSize): number {
  return size === 'xs' ? theme.maker.controlHeight.sm : fieldHeight(theme, size);
}

// v14 `.msel.sm`: the 32px pager trigger drops the soft shadow and uses the small corner.
function compact(theme: Theme): CSSObject {
  const { corner, border, ring } = theme.maker;
  return {
    ...theme.typography.caption,
    borderRadius: corner.controlSm,
    boxShadow: `inset 0 0 0 1px ${border.input}`,
    '&:hover': fieldHoverState(theme),
    '&:focus-visible, &[aria-expanded="true"]': {
      boxShadow: `inset 0 0 0 1px ${border.focused}, ${ring.focused}`,
    },
  };
}

function openLook(theme: Theme): CSSObject {
  const { input, border, ring } = theme.maker;
  return {
    '&[aria-expanded="true"]': {
      background: input.color.fillFocus,
      boxShadow: `inset 0 0 0 1px ${border.focused}, ${ring.focused}`,
    },
  };
}

// v14 `.msel`: the Maker field surface as a button, value left, chevron right.
export const TriggerButton = styled('button', {
  shouldForwardProp: (prop) => !STYLE_PROPS.includes(String(prop)),
})<{ size: SelectSize }>(({ theme, size }) => ({
  ...resetButton,
  ...fieldSurface(theme, '&:focus-visible'),
  ...openLook(theme),
  ...activeFilterLook(theme),
  ...theme.typography.fieldValue,
  ...touchTarget(triggerHeight(theme, size)),
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: theme.maker.space.xs,
  width: '100%',
  minWidth: 0,
  height: triggerHeight(theme, size),
  padding: `0 ${theme.maker.space.xs + 2}px 0 ${theme.maker.input.spacing.paddingX}px`,
  boxSizing: 'border-box',
  outline: 'none',
  textAlign: 'left',
  ...(size === 'xs' ? compact(theme) : {}),
  '&:disabled': { cursor: 'not-allowed' },
}));

export const TriggerValue = styled('span')(({ theme }) => ({
  flex: 1,
  minWidth: 0,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
  '&[data-placeholder="true"]': { color: theme.maker.input.color.placeholder },
}));

export const TriggerChevron = styled('span')(({ theme }) => ({
  display: 'inline-flex',
  flex: 'none',
  color: theme.maker.input.color.icon,
  transition: quick(theme, ['transform']),
  '[aria-expanded="true"] > &': { transform: 'rotate(180deg)' },
  '[data-disabled="true"] > &': { color: 'inherit' },
  '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
}));
