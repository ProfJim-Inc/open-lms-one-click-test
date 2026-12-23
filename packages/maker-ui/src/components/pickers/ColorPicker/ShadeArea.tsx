import type { JSX } from 'react';
import { ShadeSurface, ShadeThumb } from './ColorSliders.styles';
import { hsvToHex } from './colorModel';
import { shadeAt, shadeByKey, shadeFill } from './sliderModel';
import { useColourSlider } from './useColourSlider';
import type { ColourSliderProps } from './useColourSlider';

/** v14 `.cp-area`: saturation across, value up; drag or use the arrows (Shift for bigger steps). */
export function ShadeArea({ id, hsv, label, disabled, onChange }: ColourSliderProps): JSX.Element {
  const slider = useColourSlider({ hsv, disabled, onChange, at: shadeAt, byKey: shadeByKey });
  const hex = hsvToHex(hsv);
  return (
    <ShadeSurface
      id={`${id}-shade`}
      role="slider"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(hsv.s * 100)}
      aria-valuetext={hex}
      data-shade-area
      style={{ background: shadeFill(hsv.h) }}
      {...slider}
    >
      <ShadeThumb
        aria-hidden="true"
        style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%`, background: hex }}
      />
    </ShadeSurface>
  );
}
