import type { ReactNode } from 'react';
import type { ColorPickerLabels } from './colorLabels';

/** A preset colour; `label` names it for assistive tech (defaults to the hex). */
export interface ColorSwatch {
  value: string;
  label?: string;
}

export interface ColorPickerProps {
  /** Field label; names the whole picker. */
  label: ReactNode;
  /** Controlled colour as hex. */
  value?: string;
  /** Uncontrolled starting colour. */
  defaultValue?: string;
  /** Called with `#RRGGBB` when a swatch is chosen or a valid hex is typed. */
  onChange?: (hex: string) => void;
  /** Called when Enter is pressed on a valid hex, such as to close the popover holding the picker. */
  onConfirm?: (hex: string) => void;
  /** Preset swatches, shown under the hex field. */
  palette: readonly (string | ColorSwatch)[];
  /** Recently used colours; the app keeps the list (see `pushRecent`). */
  recent?: readonly string[];
  /** Background to check contrast against; shows the WCAG ratio and an AA lozenge. */
  contrastAgainst?: string;
  /** Ratio that passes: 4.5 (default) for body text, 3 for large text and UI parts. */
  contrastMinimum?: number;
  /** Translated strings; missing keys use the English defaults. */
  labels?: Partial<ColorPickerLabels>;
  hint?: ReactNode;
  disabled?: boolean;
  /** Base id; derived ids name the label, hint, error and groups. */
  id?: string;
  className?: string;
}
