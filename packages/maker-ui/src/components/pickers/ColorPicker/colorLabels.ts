/** Every string ColorPicker renders; pass a partial set to translate. */
export interface ColorPickerLabels {
  /** Name of the preset swatch group. */
  palette: string;
  /** Name of the recent swatch group. */
  recent: string;
  /** Name of the saturation and value area. */
  shade: string;
  /** Name of the hue slider. */
  hue: string;
  /** Name of the hex field. */
  hex: string;
  /** Error for a hex that does not parse. */
  invalidHex: string;
  /** Contrast line, given the ratio text ("4.54:1"). */
  contrast: (ratio: string) => string;
  pass: string;
  fail: string;
}

const twoPlaces = new Intl.NumberFormat('en', { maximumFractionDigits: 2 });

/** "4.47:1"; floors so a near miss never reads as a pass. */
export function formatRatio(ratio: number, format: Intl.NumberFormat = twoPlaces): string {
  return `${format.format(Math.floor(ratio * 100) / 100)}:1`;
}

export const defaultColorPickerLabels: ColorPickerLabels = {
  palette: 'Theme colours',
  recent: 'Recent',
  shade: 'Shade',
  hue: 'Hue',
  hex: 'Hex colour',
  invalidHex: 'Use a hex colour of 3 or 6 digits.',
  contrast: (ratio) => `Contrast ${ratio}`,
  pass: 'AA pass',
  fail: 'AA fail',
};
