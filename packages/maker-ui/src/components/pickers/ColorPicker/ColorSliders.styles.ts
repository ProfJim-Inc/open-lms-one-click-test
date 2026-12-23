import { styled } from '@mui/material/styles';
import type { Theme } from '@mui/material/styles';
import { hueRail } from './sliderModel';

// v14 `.cp-area:focus-visible` / `.cp-hue:focus-visible`: a 2px teal ring hugging the slider.
const ring = (theme: Theme) => ({ boxShadow: `0 0 0 2px ${theme.maker.border.focused}` });

const disabledSlider = { cursor: 'not-allowed', opacity: 0.5 } as const;

// v14 `.cp-area`: 156px saturation and value area; the gradient comes from the hue inline.
export const ShadeSurface = styled('div')(({ theme }) => ({
  position: 'relative',
  height: 156,
  borderRadius: theme.maker.corner.controlSm,
  cursor: 'crosshair',
  touchAction: 'none',
  outline: 'none',
  '&:focus-visible': ring(theme),
  '&[aria-disabled="true"]': disabledSlider,
}));

const thumb = { position: 'absolute', borderRadius: '50%', pointerEvents: 'none' } as const;

// v14 `.cp-area .th`: 14px, 2px white ring, painted in the current colour.
export const ShadeThumb = styled('span')(({ theme }) => ({
  ...thumb,
  width: 14,
  height: 14,
  boxSizing: 'border-box',
  border: `2px solid ${theme.maker.additive.colourThumb.fill}`,
  boxShadow: theme.maker.additive.colourThumb.shade,
  transform: 'translate(-50%, -50%)',
}));

// v14 `.cp-hue`: a 10px pill rail through every hue.
export const HueRail = styled('div')(({ theme }) => ({
  position: 'relative',
  height: 10,
  borderRadius: theme.maker.corner.pill,
  background: hueRail,
  cursor: 'pointer',
  touchAction: 'none',
  outline: 'none',
  '&:focus-visible': ring(theme),
  '&[aria-disabled="true"]': disabledSlider,
}));

// v14 `.cp-hue .th`: a 16px white knob centred on the rail.
export const HueThumb = styled('span')(({ theme }) => ({
  ...thumb,
  top: '50%',
  width: 16,
  height: 16,
  background: theme.maker.additive.colourThumb.fill,
  boxShadow: theme.maker.additive.colourThumb.hue,
  transform: 'translate(-50%, -50%)',
}));
