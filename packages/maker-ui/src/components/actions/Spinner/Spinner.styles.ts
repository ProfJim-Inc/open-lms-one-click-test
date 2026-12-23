import { keyframes, styled } from '@mui/material/styles';
import { visuallyHidden } from '../../internal';
import type { SpinnerSize } from './Spinner.types';

const spin = keyframes({ to: { transform: 'rotate(360deg)' } });

export const SpinnerRoot = styled('span')({
  display: 'inline-flex',
  alignItems: 'center',
  flex: 'none',
  lineHeight: 0,
});

export const SpinnerRing = styled('span', {
  shouldForwardProp: (prop) => prop !== 'size',
})<{ size: SpinnerSize }>(({ theme, size }) => ({
  display: 'block',
  width: theme.maker.iconSize[size],
  height: theme.maker.iconSize[size],
  boxSizing: 'border-box',
  borderRadius: '50%',
  border: '2px solid currentColor',
  borderRightColor: 'transparent',
  animation: `${spin} 800ms linear infinite`,
  '[data-static="true"] > &': { animation: 'none' },
  '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
}));

export const SpinnerLabel = styled('span')(visuallyHidden);
