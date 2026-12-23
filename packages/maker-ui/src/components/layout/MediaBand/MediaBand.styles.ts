import { styled } from '@mui/material/styles';

// Maker `MediaBand`: a full-width band that crops its media to the ratio, on the card fill.
export const BandRoot = styled('div')(({ theme }) => ({
  position: 'relative',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  // Pinned, because aspect-ratio would otherwise narrow a height-capped band instead of cropping.
  width: '100%',
  overflow: 'hidden',
  backgroundColor: theme.maker.additive.card.mediaBand.fill,
}));

export const BAND_FILL = {
  width: '100%',
  height: '100%',
  objectFit: 'cover',
  display: 'block',
} as const;

export const BandSpinner = styled('span')(({ theme }) => ({
  position: 'absolute',
  display: 'flex',
  color: theme.maker.additive.card.mediaBand.spinner,
}));
