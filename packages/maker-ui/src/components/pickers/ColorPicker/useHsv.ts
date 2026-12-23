import { useState } from 'react';
import { hexToHsv, hsvToHex, parseHex } from './colorModel';
import type { Hsv } from './colorModel';

const WHITE: Hsv = { h: 0, s: 0, v: 1 };

function start(value: string, fallback?: string): Hsv {
  const hex = parseHex(value) ?? (fallback ? parseHex(fallback) : null);
  return hex ? hexToHsv(hex) : WHITE;
}

/**
 * The sliders' HSV, kept apart from the hex so the hue survives greys and black; it follows the hex
 * whenever the hex changes to a colour it does not already show.
 */
export function useHsv(value: string, fallback?: string) {
  const [state, setState] = useState(() => ({ hsv: start(value, fallback), from: value }));
  if (parseHex(value) && value !== state.from && value !== hsvToHex(state.hsv)) {
    setState({ hsv: hexToHsv(value), from: value });
  }
  /** Moves the sliders and returns the hex they now show. */
  const set = (hsv: Hsv): string => {
    const hex = hsvToHex(hsv);
    setState({ hsv, from: hex });
    return hex;
  };
  return { hsv: state.hsv, set };
}
