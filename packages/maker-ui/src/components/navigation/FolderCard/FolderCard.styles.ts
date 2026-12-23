import { styled } from '@mui/material/styles';
import { focusRing, quick, resetButton } from '../../internal';

// Phone and small-tablet widths from v14's subfolder grid (one column, then two).
const ONE_COLUMN_MAX = 519;
const TWO_COLUMNS_MAX = 780;

// v14 `.pm-subfolder-list`: compact responsive columns of at least 220px.
export const FolderGridRoot = styled('ul')(({ theme }) => ({
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 220px), 1fr))',
  gap: theme.maker.space.xs,
  margin: 0,
  padding: 0,
  listStyle: 'none',
  [`@media (min-width: ${ONE_COLUMN_MAX + 1}px) and (max-width: ${TWO_COLUMNS_MAX}px)`]: {
    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
  },
  [`@media (max-width: ${ONE_COLUMN_MAX}px)`]: { gridTemplateColumns: 'minmax(0, 1fr)' },
}));

// v14 `.pm-subfolder-row`: card surface, hairline edge, 10px corner, 4px inset.
export const FolderCardRoot = styled('li')(({ theme }) => {
  const { surface, border, corner, space } = theme.maker;
  return {
    display: 'flex',
    alignItems: 'center',
    minWidth: 0,
    padding: space.xxs,
    background: surface.card,
    border: `1px solid ${border.default}`,
    borderRadius: corner.controlMd,
  };
});

// v14 `.pm-subfolder-open`: 36px (44px on phones), hover and pressed washes, focus ring.
export const FolderCardOpen = styled('button')(({ theme }) => {
  const { space, corner, surface, text, iconSize } = theme.maker;
  return {
    ...resetButton,
    ...theme.typography.body2,
    display: 'flex',
    alignItems: 'center',
    gap: space.xs,
    flex: '1 1 auto',
    minWidth: 0,
    minHeight: 36,
    padding: `0 ${space.xs}px`,
    borderRadius: corner.controlSm,
    color: text.primary,
    textAlign: 'left',
    transition: quick(theme, ['background-color']),
    '&:hover': { background: surface.tertiaryHover },
    '&:active': { background: surface.tertiaryPressed },
    '&:focus-visible': focusRing(theme),
    '& > svg': { flex: 'none', width: iconSize.sm, height: iconSize.sm, color: text.secondary },
    [`@media (max-width: ${TWO_COLUMNS_MAX}px)`]: { minHeight: 44 },
  };
});

export const FolderCardActions = styled('span')({ display: 'inline-flex', flex: 'none' });
