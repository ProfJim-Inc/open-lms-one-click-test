import type { JSX } from 'react';
import { HueRail, HueThumb } from './ColorSliders.styles';
import { hueAt, hueByKey } from './sliderModel';
import { useColourSlider } from './useColourSlider';
import type { ColourSliderProps } from './useColourSlider';

/** v14 `.cp-hue`: hue 0–360; drag, or arrows by 4° (Shift 20°), wrapping round. */
export function HueSlider({ id, hsv, label, disabled, onChange }: ColourSliderProps): JSX.Element {
  const slider = useColourSlider({ hsv, disabled, onChange, at: hueAt, byKey: hueByKey });
  return (
    <HueRail
      id={`${id}-hue`}
      role="slider"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={360}
      aria-valuenow={Math.round(hsv.h)}
      data-hue-slider
      {...slider}
    >
      <HueThumb aria-hidden="true" style={{ left: `${(hsv.h / 360) * 100}%` }} />
    </HueRail>
  );
}
