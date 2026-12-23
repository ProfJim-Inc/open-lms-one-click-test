import { styled } from '@mui/material/styles';
import { fieldSurface, focusRing, innerInput, resetButton } from '../../internal';

// v14 `.domains`: wrapping field, 44px minimum, 6px inner padding.
export const ChipFrame = styled('div')(({ theme }) => ({
  ...fieldSurface(theme),
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: theme.maker.space.xxs + 2,
  minHeight: theme.maker.input.size.height,
  padding: theme.maker.space.xxs + 2,
  boxSizing: 'border-box',
  minWidth: 0,
  cursor: 'text',
}));

export const ChipList = styled('ul')({
  display: 'contents',
  listStyle: 'none',
  margin: 0,
  padding: 0,
});

// v14 `.dchip`: 30px pill, selected-subtle fill, teal edge.
export const ChipItem = styled('li')(({ theme }) => {
  const { surface, border, corner, input, space } = theme.maker;
  return {
    ...theme.typography.chip,
    display: 'inline-flex',
    alignItems: 'center',
    gap: 2,
    height: theme.maker.controlHeight.xs + space.xxs + 2,
    maxWidth: '100%',
    padding: `0 ${space.xxs}px 0 ${space.sm - 2}px`,
    borderRadius: corner.pill,
    background: surface.selectedSubtle,
    boxShadow: `inset 0 0 0 1px ${border.selected}`,
    color: input.color.optionSelectedText,
    boxSizing: 'border-box',
    '&[data-locked="true"]': { paddingRight: space.sm - 2 },
  };
});

export const ChipText = styled('span')({
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
});

export const ChipRemove = styled('button')(({ theme }) => ({
  ...resetButton,
  display: 'grid',
  placeItems: 'center',
  flex: 'none',
  width: theme.maker.controlHeight.xs - 2,
  height: theme.maker.controlHeight.xs - 2,
  borderRadius: '50%',
  '&:hover': { background: theme.maker.surface.tertiaryPressed },
  '&:focus-visible': focusRing(theme),
}));

export const ChipDraft = styled('input')(({ theme }) => ({
  ...innerInput(theme),
  // v14 `.domains input`: shares the chip row and wraps only when the row is full.
  flex: '1 1 120px',
  minWidth: 120,
  height: theme.maker.controlHeight.xs + theme.maker.space.xxs + 2,
  padding: `0 ${theme.maker.space.xxs + 2}px`,
}));
