'use client';

import { styled } from '@mui/material/styles';

const ONE_COLUMN = 'minmax(0, 1fr)';

/** The colors and logo beside the picture, or one under the other where there is no room. */
export const Columns = styled('div')(({ theme }) => ({
  display: 'grid',
  gridTemplateColumns: '1fr 1fr',
  gap: 40,
  alignItems: 'start',
  [theme.breakpoints.down('lg')]: { gridTemplateColumns: ONE_COLUMN, gap: 28 },
}));

export const Fields = styled('div')({ display: 'grid', gap: 28, minWidth: 0 });

export const Pair = styled('div')(({ theme }) => ({
  display: 'grid',
  gridTemplateColumns: '1fr 1fr',
  gap: 16,
  [theme.breakpoints.down('sm')]: { gridTemplateColumns: ONE_COLUMN },
}));

export const Field = styled('div')({ display: 'grid', gap: 8, minWidth: 0 });

export const Label = styled('span')(({ theme }) => ({
  ...theme.typography.label,
  color: theme.maker.text.primary,
}));

export const Small = styled('span')(({ theme }) => ({
  ...theme.typography.bodySm,
  color: theme.maker.text.secondary,
}));

export const Swatch = styled('button')(({ theme }) => {
  const { border, input, corner, focusRing } = theme.maker;
  return {
    ...theme.typography.body,
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    width: '100%',
    minHeight: 48,
    padding: '0 12px',
    color: input.color.text,
    background: input.color.fillFocus,
    border: `1px solid ${border.input}`,
    borderRadius: corner.controlLg,
    cursor: 'pointer',
    '&:focus-visible': {
      outline: `${focusRing.width}px solid ${border.focused}`,
      outlineOffset: focusRing.offset,
    },
    '& i': {
      width: 26,
      height: 26,
      borderRadius: 7,
      boxShadow: `inset 0 0 0 1px ${theme.maker.additive.swatch.edge}`,
    },
  };
});

export const Drop = styled('div')(({ theme }) => ({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: 14,
  minWidth: 0,
  padding: 14,
  border: `1.5px dashed ${theme.maker.border.bold}`,
  borderRadius: theme.maker.corner.controlLg,
  '&[data-over="true"]': { background: theme.maker.input.color.dragoverFill },
}));

/** On the menu's own color, as people will see the logo. */
export const LogoPlate = styled('span')(({ theme }) => ({
  display: 'grid',
  flex: 'none',
  placeItems: 'center',
  width: 88,
  height: 52,
  padding: 8,
  background: theme.maker.rail.bg,
  borderRadius: theme.maker.corner.controlSm,
  '& img': { maxWidth: '100%', maxHeight: 36, objectFit: 'contain' },
}));

export const Row = styled('div')({ display: 'flex', flexWrap: 'wrap', gap: 8 });

export const Picture = styled('img')(({ theme }) => ({
  display: 'block',
  width: '100%',
  aspectRatio: '16 / 9',
  objectFit: 'cover',
  borderRadius: theme.maker.corner.controlSm,
  background: theme.maker.surface.inset,
}));
