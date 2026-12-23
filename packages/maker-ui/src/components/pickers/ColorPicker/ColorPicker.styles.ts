import { styled } from '@mui/material/styles';
import { fieldSurface, focusRing, quick, resetButton } from '../../internal';

// v14 `.cpick`: 12px between rows, never wider than its container.
export const PickerBody = styled('div')(({ theme }) => ({
  display: 'grid',
  gap: theme.maker.space.sm,
  minWidth: 0,
}));

// v14 `.cp-row`: live preview swatch beside the hex field.
export const HexRow = styled('div')(({ theme }) => ({
  display: 'flex',
  gap: theme.maker.space.xs,
  alignItems: 'center',
  minWidth: 0,
}));

export const PreviewSwatch = styled('span')(({ theme }) => ({
  flex: 'none',
  width: 36,
  height: 36,
  borderRadius: theme.maker.corner.controlSm,
  boxShadow: `inset 0 0 0 1px ${theme.maker.additive.swatch.edge}`,
}));

// v14 `.cp-hex`: 36px Maker field, tabular upper-case digits.
export const HexInput = styled('input')(({ theme }) => ({
  ...fieldSurface(theme, '&:focus'),
  ...theme.typography.bodySm,
  flex: 1,
  minWidth: 0,
  height: 36,
  boxSizing: 'border-box',
  border: 0,
  outline: 'none',
  padding: '0 10px',
  borderRadius: theme.maker.corner.controlSm,
  fontVariantNumeric: 'tabular-nums',
  textTransform: 'uppercase',
  '&:disabled': { cursor: 'not-allowed' },
}));

// v14 `.cp-label`.
export const GroupLabel = styled('span')(({ theme }) => ({
  ...theme.typography.micro,
  color: theme.maker.text.secondary,
}));

export const SwatchSection = styled('div')({ display: 'grid', gap: 6, minWidth: 0 });

// v14 `.cp-sws`.
export const SwatchList = styled('div')({ display: 'flex', flexWrap: 'wrap', gap: 6 });

export const SwatchButton = styled('button')(({ theme }) => {
  const { corner, border, additive } = theme.maker;
  return {
    ...resetButton,
    width: 24,
    height: 24,
    borderRadius: corner.controlXs,
    boxShadow: `inset 0 0 0 1px ${additive.swatch.edge}`,
    transition: quick(theme, ['transform', 'box-shadow']),
    '&:hover': { transform: 'scale(1.08)' },
    '&[aria-checked="true"]': {
      boxShadow: `inset 0 0 0 1px ${additive.swatch.edge}, 0 0 0 2px ${theme.maker.surface.overlay}, 0 0 0 4px ${border.selected}`,
    },
    '&:focus-visible': focusRing(theme),
    '&:disabled': { cursor: 'not-allowed', transform: 'none', opacity: 0.5 },
    '@media (prefers-reduced-motion: reduce)': { '&:hover': { transform: 'none' } },
  };
});

// Contrast line: ratio text and an AA lozenge.
export const ContrastLine = styled('div')(({ theme }) => ({
  ...theme.typography.caption,
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: theme.maker.space.xs,
  color: theme.maker.text.secondary,
  fontVariantNumeric: 'tabular-nums',
}));

export const Lozenge = styled('span')(({ theme }) => {
  const { lozenge, corner } = theme.maker;
  return {
    ...theme.typography.chip,
    display: 'inline-flex',
    alignItems: 'center',
    height: 22,
    padding: '0 8px',
    borderRadius: corner.pill,
    background: lozenge.error.bg,
    color: lozenge.error.fg,
    boxShadow: `inset 0 0 0 1px ${lozenge.error.border}`,
    '&[data-pass="true"]': {
      background: lozenge.success.bg,
      color: lozenge.success.fg,
      boxShadow: `inset 0 0 0 1px ${lozenge.success.border}`,
    },
  };
});
