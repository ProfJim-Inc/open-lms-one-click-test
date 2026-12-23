import { styled } from '@mui/material/styles';

// v14 `.meter`: 6px track in paper 400, teal 600 fill.
export const MeterTrack = styled('span')(({ theme }) => ({
  display: 'block',
  height: 6,
  overflow: 'hidden',
  borderRadius: 3,
  background: theme.maker.scale.paper['400'],
  '& > i': {
    display: 'block',
    height: '100%',
    borderRadius: 3,
    background: theme.maker.scale.teal['600'],
  },
}));
