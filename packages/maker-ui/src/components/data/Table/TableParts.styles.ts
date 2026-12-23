import { styled } from '@mui/material/styles';
import { focusRing, quick, resetButton } from '../../internal';

// v14 `.sort`: the arrow shows on hover and stays on the sorted column.
export const SortButton = styled('button')(({ theme }) => {
  const { input, corner, space } = theme.maker;
  return {
    ...resetButton,
    display: 'inline-flex',
    alignItems: 'center',
    gap: space.xxs,
    padding: '2px 6px',
    margin: '0 -6px',
    borderRadius: corner.controlXs,
    fontWeight: 'inherit',
    whiteSpace: 'nowrap',
    '& svg': { opacity: 0, transition: quick(theme, ['opacity', 'transform']) },
    '&:hover': { background: input.color.optionHover },
    '&:hover svg': { opacity: 0.6 },
    '&:focus-visible': focusRing(theme),
    '[aria-sort] > & svg': { opacity: 1 },
    '[aria-sort="descending"] > & svg': { transform: 'rotate(180deg)' },
    '[data-align="end"] > &': { flexDirection: 'row-reverse' },
  };
});

// Error and empty rows span every column.
export const StateCell = styled('td')({ padding: 0 });

// Pinned to the visible box width, so the message stays in view on a scrolled, narrow table.
export const StateBox = styled('div')(({ theme }) => ({
  position: 'sticky',
  left: 0,
  width: '100cqw',
  maxWidth: '100%',
  boxSizing: 'border-box',
  '&[data-state="error"]': {
    padding: `40px ${theme.maker.space.md}px`,
    textAlign: 'center',
  },
}));

export const ErrorBox = styled('div')(({ theme }) => ({
  ...theme.typography.bodySm,
  display: 'grid',
  justifyItems: 'center',
  gap: theme.maker.space.xs,
  color: theme.maker.input.color.messageError,
}));

export const SkeletonCell = styled('td')(({ theme }) => {
  const { border, borderWidth, space } = theme.maker;
  return {
    height: 56,
    padding: `${space.xs}px ${space.md}px`,
    borderBottom: `${borderWidth.default}px solid ${border.default}`,
    verticalAlign: 'middle',
  };
});
