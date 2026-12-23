'use client';

import { styled } from '@mui/material/styles';

export const Group = styled('fieldset')({
  display: 'grid',
  gap: 8,
  minWidth: 0,
  margin: 0,
  padding: 0,
  border: 0,
});

export const Name = styled('legend')(({ theme }) => ({
  ...theme.typography.label,
  padding: 0,
  marginBottom: 8,
}));

export const Chips = styled('div')({ display: 'flex', flexWrap: 'wrap', gap: 8, minWidth: 0 });

/** One category, as the pills above the list of courses. */
export const Chip = styled('button')(({ theme }) => {
  const { surface, border, text } = theme.maker;
  return {
    ...theme.typography.bodySm,
    fontWeight: theme.typography.fontWeightMedium,
    minHeight: 36,
    maxWidth: '100%',
    padding: '4px 14px',
    border: `1px solid ${border.bold}`,
    borderRadius: 999,
    background: surface.card,
    color: text.primary,
    cursor: 'pointer',
    overflowWrap: 'anywhere',
    '&[aria-pressed="true"]': {
      background: surface.action,
      borderColor: surface.action,
      color: text.onAction,
    },
    '&:focus-visible': { outline: `2px solid ${border.focused}`, outlineOffset: 2 },
    '&:disabled': { background: surface.disabled, color: text.disabled, cursor: 'default' },
    '@media (pointer: coarse)': { minHeight: 44, paddingInline: 16 },
  };
});

export const NewChip = styled(Chip)(({ theme }) => ({
  borderStyle: 'dashed',
  background: 'none',
  color: theme.maker.text.link,
}));

export const NewRow = styled('div')({
  display: 'grid',
  gridTemplateColumns: 'minmax(0, 320px) auto',
  justifyContent: 'start',
  // The button stands beside the box, under the box's own label.
  alignItems: 'end',
  gap: 8,
});

export const Problem = styled('p')(({ theme }) => ({
  ...theme.typography.caption,
  margin: 0,
  color: theme.maker.status.error.fg,
}));
