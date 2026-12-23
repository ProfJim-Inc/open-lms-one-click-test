import { styled } from '@mui/material/styles';
import { fieldHeight, fieldSurface, innerInput } from './fieldStyles';
import type { FieldSize } from './fieldStyles';

/** Maker field frame holding an input plus optional affixes; states come from data attributes. */
export const FieldBox = styled('div', {
  shouldForwardProp: (prop) => prop !== 'size',
})<{ size: FieldSize }>(({ theme, size }) => ({
  ...fieldSurface(theme),
  display: 'flex',
  alignItems: 'center',
  gap: theme.maker.input.spacing.gap,
  height: fieldHeight(theme, size),
  minWidth: 0,
  padding: `0 ${theme.maker.input.spacing.paddingX}px`,
  boxSizing: 'border-box',
  cursor: 'text',
}));

/** The bare input inside a FieldBox. */
export const FieldInput = styled('input')(({ theme }) => innerInput(theme));

/** Prefix or suffix text and icons in a FieldBox. */
export const FieldAffix = styled('span')(({ theme }) => ({
  ...theme.typography.fieldValue,
  display: 'inline-flex',
  alignItems: 'center',
  flex: 'none',
  color: theme.maker.input.color.helper,
  '& svg': { color: theme.maker.input.color.icon },
}));
