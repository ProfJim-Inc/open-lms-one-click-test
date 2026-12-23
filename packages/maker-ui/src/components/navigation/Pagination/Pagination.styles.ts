import { styled } from '@mui/material/styles';
import { focusRing, quick, resetButton, touchTarget } from '../../internal';

// v14 `.tfoot`: range text left, pager right; wraps when narrow. A table footer adds the edge and padding.
export const PaginationRoot = styled('nav')(({ theme }) => ({
  ...theme.typography.caption,
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: theme.maker.space.sm,
  minWidth: 0,
  color: theme.maker.text.secondary,
}));

// v14 `.pager`.
export const PagerGroup = styled('div')(({ theme }) => ({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: theme.maker.space.xs,
  minWidth: 0,
}));

export const PagerText = styled('span')({
  fontVariantNumeric: 'tabular-nums',
  whiteSpace: 'nowrap',
  '&:empty': { display: 'none' },
});

export const PagerSteps = styled('span')(({ theme }) => ({
  display: 'inline-flex',
  gap: theme.maker.space.xxs,
}));

// v14 `.seg`, compacted to the 32px pager row.
export const SizeChoice = styled('div')(({ theme }) => {
  const { surface, border, corner } = theme.maker;
  return {
    display: 'inline-flex',
    gap: 2,
    padding: 2,
    borderRadius: corner.controlSm,
    background: surface.inset,
    boxShadow: `inset 0 0 0 1px ${border.default}`,
  };
});

export const SizeOption = styled('button')(({ theme }) => {
  const { text, corner, controlHeight, input, border, surface, space } = theme.maker;
  const height = controlHeight.sm - 4;
  return {
    ...resetButton,
    ...theme.typography.chip,
    ...touchTarget(height),
    height,
    minWidth: height,
    padding: `0 ${space.xs}px`,
    borderRadius: corner.controlXs,
    color: text.primary,
    fontVariantNumeric: 'tabular-nums',
    transition: quick(theme, ['background-color', 'box-shadow', 'color']),
    '&:hover': { background: input.color.optionHover },
    '&[aria-pressed="true"]': {
      background: surface.selectedSubtle,
      boxShadow: `inset 0 0 0 1px ${border.selected}`,
      color: input.color.optionSelectedText,
    },
    '&:focus-visible': focusRing(theme),
  };
});
