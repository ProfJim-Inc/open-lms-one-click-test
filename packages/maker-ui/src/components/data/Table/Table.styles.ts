import { styled } from '@mui/material/styles';
import type { CSSObject, Theme } from '@mui/material/styles';
import { focusRing, quick } from '../../internal';

// v14 `.tbl`: field fill, hairline edge, 12px corner.
export const TableFrame = styled('div')(({ theme }) => {
  const { input, border, borderWidth, corner } = theme.maker;
  return {
    minWidth: 0,
    overflow: 'hidden',
    background: input.color.fill,
    border: `${borderWidth.default}px solid ${border.default}`,
    borderRadius: corner.controlLg,
  };
});

// v14 `.tscroll`: narrow screens scroll the table here, never the page.
export const TableScroll = styled('div')(({ theme }) => ({
  overflow: 'auto',
  overscrollBehaviorX: 'contain',
  containerType: 'inline-size',
  '&:focus-visible': { ...focusRing(theme), outlineOffset: -2 },
}));

export const TableCaption = styled('caption')(({ theme }) => ({
  ...theme.typography.label,
  padding: `${theme.maker.space.sm}px ${theme.maker.space.md}px`,
  textAlign: 'left',
  color: theme.maker.text.primary,
  '&[data-hidden="true"]': {
    position: 'absolute',
    width: 1,
    height: 1,
    overflow: 'hidden',
    clip: 'rect(0 0 0 0)',
    whiteSpace: 'nowrap',
  },
}));

export const TableRoot = styled('table')(({ theme }) => ({
  ...theme.typography.bodySm,
  width: '100%',
  borderCollapse: 'separate',
  borderSpacing: 0,
  color: theme.maker.text.primary,
  '& [data-align="end"]': { textAlign: 'right', fontVariantNumeric: 'tabular-nums' },
  '& [data-align="center"]': { textAlign: 'center' },
  // Busy (the next page is loading): rows dim; TableBody makes them inert until the new rows arrive.
  '& tbody': { transition: quick(theme, ['opacity']) },
  '&[aria-busy="true"] tbody': { opacity: 0.55 },
}));

// A pinned column's right edge: drawn over the cell (no layout shift), shown once the box scrolls sideways.
const pinnedEdge = (color: string) => ({
  '&::after': {
    content: '""',
    position: 'absolute' as const,
    top: 0,
    right: 0,
    bottom: 0,
    width: 1,
    background: color,
    opacity: 0,
  },
  '[data-scrolled-x] &::after': { opacity: 1 },
});

// Phones: a pinned column would cover most of the box, so it scrolls with the rest.
const phoneUnpin = (theme: Theme, cell: CSSObject): CSSObject => ({
  [`@media (max-width: ${theme.maker.additive.breakpoints.sm - 1}px)`]: {
    ...cell,
    '&::after': { display: 'none' },
  },
});

// v14 `th`: 40px, paper 300, sticky inside the scroll box.
export const HeadCell = styled('th')(({ theme }) => {
  const { border, borderWidth, text, scale } = theme.maker;
  return {
    ...theme.typography.caption,
    position: 'sticky',
    top: 0,
    zIndex: 1,
    height: 40,
    padding: `0 ${theme.maker.space.md}px`,
    background: scale.paper['300'],
    borderBottom: `${borderWidth.default}px solid ${border.default}`,
    fontWeight: theme.typography.fontWeightMedium,
    color: text.secondary,
    textAlign: 'left',
    whiteSpace: 'nowrap',
    '&[aria-sort]': { color: text.primary },
    '&[data-pinned="true"]': {
      left: 0,
      zIndex: 2,
      ...pinnedEdge(border.default),
      ...phoneUnpin(theme, { left: 'auto' }),
    },
  };
});

// v14 `td`: 56px rows with hairlines; the last row has none.
export const BodyCell = styled('td')(({ theme }) => {
  const { border, borderWidth, space, input } = theme.maker;
  return {
    height: 56,
    padding: `${space.xs}px ${space.md}px`,
    borderBottom: `${borderWidth.default}px solid ${border.default}`,
    verticalAlign: 'middle',
    transition: quick(theme, ['background-color']),
    'tr:last-of-type > &': { borderBottom: 0 },
    // Pinned first column: opaque, so the scrolled columns pass under it.
    '&[data-pinned="true"]': {
      position: 'sticky',
      left: 0,
      zIndex: 1,
      background: input.color.fill,
      ...pinnedEdge(border.default),
      ...phoneUnpin(theme, { position: 'static' }),
    },
  };
});

// Fixed narrow columns: selection checkbox and row actions (v14 `td.act`).
export const ControlCell = styled(BodyCell)(({ theme }) => ({
  width: 48,
  paddingRight: 0,
  '&[data-control="actions"]': {
    width: 56,
    padding: `0 ${theme.maker.space.sm}px 0 0`,
    textAlign: 'right',
  },
}));

export const ControlHeadCell = styled(HeadCell)(({ theme }) => ({
  width: 48,
  paddingRight: 0,
  '&[data-control="actions"]': { width: 56, padding: `0 ${theme.maker.space.sm}px 0 0` },
}));

export const BodyRow = styled('tr')(({ theme }) => {
  const { input, surface, border } = theme.maker;
  return {
    outline: 0,
    '&[data-selected="true"] > td': { background: surface.selectedSubtle },
    '&[data-interactive="true"]': { cursor: 'pointer' },
    '&[data-interactive="true"]:hover > td': { background: input.color.optionHover },
    // The pinned cell keeps its solid fill under the tint, so scrolled columns never show through.
    '&[data-interactive="true"]:hover > td[data-pinned="true"]': {
      background: `linear-gradient(${input.color.optionHover}, ${input.color.optionHover}), ${input.color.fill}`,
    },
    '&:focus-visible > td': {
      boxShadow: `inset 0 2px 0 ${border.focused}, inset 0 -2px 0 ${border.focused}`,
    },
  };
});

// v14 `.tfoot`.
// v14 `.tbar`: one wrapping row above the head, sharing the table's frame.
export const TableToolbar = styled('div')(({ theme }) => {
  const { border, borderWidth, space } = theme.maker;
  return {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: space.sm,
    padding: `${space.sm}px ${space.md}px`,
    borderBottom: `${borderWidth.default}px solid ${border.default}`,
  };
});

export const TableFooter = styled('div')(({ theme }) => {
  const { border, borderWidth, space } = theme.maker;
  return {
    padding: `10px ${space.md}px`,
    borderTop: `${borderWidth.default}px solid ${border.default}`,
  };
});
