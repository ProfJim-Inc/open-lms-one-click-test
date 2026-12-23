import { styled } from '@mui/material/styles';

// v14 `.pm-picker`: at least 340px, never wider than the viewport less a 12px gutter each side.
export const SEARCH_PANEL_MIN_WIDTH = 340;
const VIEWPORT_GUTTER = 24;

/** Paper width for a search panel under a trigger of `anchorWidth`. */
export function searchPanelWidth(anchorWidth: number, viewport: number): number {
  const wanted = Math.max(SEARCH_PANEL_MIN_WIDTH, Math.round(anchorWidth));
  return Math.max(0, Math.min(wanted, viewport - VIEWPORT_GUTTER));
}

// v14 `.pm-picker-search`.
export const SearchHead = styled('div')(({ theme }) => ({
  flex: 'none',
  padding: theme.maker.space.xs + 2,
  borderBottom: `1px solid ${theme.maker.border.default}`,
}));

export const SearchBody = styled('div')({
  display: 'flex',
  flexDirection: 'column',
  flex: 1,
  minHeight: 0,
});

// v14 `.pm-picker-count`.
export const SearchFoot = styled('div')(({ theme }) => ({
  ...theme.typography.caption,
  flex: 'none',
  padding: `${theme.maker.space.xs}px ${theme.maker.space.sm}px`,
  borderTop: `1px solid ${theme.maker.border.default}`,
  color: theme.maker.text.secondary,
}));
