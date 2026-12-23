import type { JSX } from 'react';
import { formatRatio } from './colorLabels';
import type { ColorPickerLabels } from './colorLabels';
import { ContrastLine, Lozenge } from './ColorPicker.styles';
import { contrastCheck, parseHex } from './colorModel';

export interface ContrastNoteProps {
  colour: string;
  /** No note without a background. */
  against?: string;
  minimum: number;
  labels: ColorPickerLabels;
}

/** WCAG ratio of the colour on `against`, with an AA pass or fail lozenge; polite live region. */
export function ContrastNote({
  colour,
  against,
  minimum,
  labels,
}: ContrastNoteProps): JSX.Element | null {
  const fg = parseHex(colour);
  const bg = against ? parseHex(against) : null;
  if (!fg || !bg) {
    return null;
  }
  const check = contrastCheck(fg, bg, minimum);
  return (
    <ContrastLine aria-live="polite" aria-atomic="true" data-contrast>
      <span>{labels.contrast(formatRatio(check.ratio))}</span>
      <Lozenge data-pass={check.passes || undefined}>
        {check.passes ? labels.pass : labels.fail}
      </Lozenge>
    </ContrastLine>
  );
}
