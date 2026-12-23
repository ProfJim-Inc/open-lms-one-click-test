import { styled } from '@mui/material/styles';
import { FieldInput, focusRing, quick, resetButton, touchTarget } from '../../internal';

export const SearchInput = styled(FieldInput)({
  '&::-webkit-search-cancel-button, &::-webkit-search-decoration': { appearance: 'none' },
});

// v14 `.pm-search-clear`: 24px square, controlXs corner, gold wash on hover, inset on press.
export const ClearButton = styled('button')(({ theme }) => {
  const { controlHeight, corner, input, text, shadows } = theme.maker;
  return {
    ...resetButton,
    ...touchTarget(controlHeight.xs),
    display: 'grid',
    placeItems: 'center',
    flex: 'none',
    width: controlHeight.xs,
    height: controlHeight.xs,
    borderRadius: corner.controlXs,
    color: input.color.helper,
    transition: quick(theme, ['background-color', 'color']),
    '&:hover': { background: input.color.optionHover, color: text.primary },
    '&:active': { background: input.color.optionHover, boxShadow: shadows.inset },
    '&:focus-visible': focusRing(theme),
  };
});
