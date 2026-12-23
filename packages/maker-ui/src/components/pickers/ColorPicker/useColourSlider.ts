import { useRef } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';
import type { Hsv } from './colorModel';

export interface ColourSliderOptions {
  hsv: Hsv;
  disabled?: boolean;
  onChange: (hsv: Hsv) => void;
  /** The colour at a point, given as 0–1 fractions of the slider's width and height. */
  at: (hsv: Hsv, x: number, y: number) => Hsv;
  /** The colour after a key press; null leaves the key alone. */
  byKey: (hsv: Hsv, key: string, shift: boolean) => Hsv | null;
}

/** Props shared by the shade area and the hue slider. */
export interface ColourSliderProps {
  id: string;
  hsv: Hsv;
  label: string;
  disabled?: boolean;
  onChange: (hsv: Hsv) => void;
}

const fraction = (offset: number, size: number): number => (size > 0 ? offset / size : 0);

/** Arrow keys move the colour; a key the slider doesn't use is left alone. */
const keyHandler =
  ({ hsv, disabled, onChange, byKey }: Omit<ColourSliderOptions, 'at'>) =>
  (event: KeyboardEvent<HTMLElement>): void => {
    const next = disabled ? null : byKey(hsv, event.key, event.shiftKey);
    if (next) {
      event.preventDefault();
      onChange(next);
    }
  };

/** Pointer drag (with pointer capture) and arrow keys for a colour slider; inert when disabled. */
export function useColourSlider({ hsv, disabled, onChange, at, byKey }: ColourSliderOptions) {
  const dragging = useRef(false);
  const point = (event: PointerEvent<HTMLElement>): void => {
    const box = event.currentTarget.getBoundingClientRect();
    const x = fraction(event.clientX - box.left, box.width);
    onChange(at(hsv, x, fraction(event.clientY - box.top, box.height)));
  };
  const onPointerDown = (event: PointerEvent<HTMLElement>): void => {
    if (disabled || event.button !== 0) {
      return;
    }
    // No text selection while dragging; focus by hand since the default is prevented.
    event.preventDefault();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    event.currentTarget.focus();
    dragging.current = true;
    point(event);
  };
  const onPointerMove = (event: PointerEvent<HTMLElement>): void => {
    if (dragging.current) {
      point(event);
    }
  };
  const stop = (): void => {
    dragging.current = false;
  };
  const onKeyDown = keyHandler({ hsv, disabled, onChange, byKey });
  return {
    tabIndex: disabled ? -1 : 0,
    'aria-disabled': disabled || undefined,
    onPointerDown,
    onPointerMove,
    onPointerUp: stop,
    onLostPointerCapture: stop,
    onKeyDown,
  };
}
