import { styled } from '@mui/material/styles';
import { visuallyHidden } from '../../internal';

// v14 `.card`: paper fill, hairline, 16px corner; 32px padding, 20px below md.
export const ChartCard = styled('section')(({ theme }) => {
  const { surface, border, borderWidth, corner, space, additive } = theme.maker;
  return {
    display: 'grid',
    alignContent: 'start',
    gap: space.md,
    minWidth: 0,
    padding: space.xl,
    background: surface.card,
    border: `${borderWidth.default}px solid ${border.default}`,
    borderRadius: corner.container,
    [`@media (max-width: ${additive.breakpoints.md}px)`]: { padding: 20 },
  };
});

export const ChartHeader = styled('header')(({ theme }) => ({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'flex-start',
  justifyContent: 'space-between',
  gap: theme.maker.space.xs,
  minWidth: 0,
}));

export const ChartHeading = styled('div')({ display: 'grid', gap: 2, minWidth: 0 });

export const ChartTitle = styled('h3')(({ theme }) => ({
  ...theme.typography.cardTitle,
  margin: 0,
  color: theme.maker.text.primary,
}));

export const ChartDescription = styled('p')(({ theme }) => ({
  ...theme.typography.caption,
  margin: 0,
  color: theme.maker.text.secondary,
}));

export const ChartActions = styled('div')(({ theme }) => ({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: theme.maker.space.xs,
}));

export const ChartPlot = styled('div')({
  position: 'relative',
  minWidth: 0,
  '&[data-empty="true"]': { display: 'grid', placeItems: 'center' },
});

export const LegendList = styled('ul')(({ theme }) => ({
  ...theme.typography.caption,
  display: 'flex',
  flexWrap: 'wrap',
  gap: `${theme.maker.space.xxs}px ${theme.maker.space.md}px`,
  margin: 0,
  padding: 0,
  listStyle: 'none',
  color: theme.maker.text.secondary,
}));

export const LegendItem = styled('li')({ display: 'inline-flex', alignItems: 'center', gap: 6 });

export const LegendSwatch = styled('span')({
  width: 10,
  height: 10,
  borderRadius: 3,
  flex: 'none',
});

export const HiddenTable = styled('div')({
  '&[data-visible="false"]': visuallyHidden,
});

export const DataTable = styled('table')(({ theme }) => {
  const { border, borderWidth, text, space } = theme.maker;
  const edge = `${borderWidth.default}px solid ${border.default}`;
  return {
    ...theme.typography.caption,
    width: '100%',
    borderCollapse: 'collapse',
    color: text.primary,
    '& th, & td': {
      padding: `${space.xxs}px ${space.xs}px`,
      borderBottom: edge,
      textAlign: 'right',
    },
    '& th:first-of-type, & td:first-of-type': { textAlign: 'left' },
    '& th': { fontWeight: theme.typography.fontWeightMedium, color: text.secondary },
    '& td': { fontVariantNumeric: 'tabular-nums' },
  };
});

export const DataCaption = styled('caption')(visuallyHidden);
