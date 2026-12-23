import { styled } from '@mui/material/styles';

/** Keeps digits from jittering while they change. */
export const CountUpRoot = styled('span')({
  fontVariantNumeric: 'tabular-nums',
  whiteSpace: 'nowrap',
});
