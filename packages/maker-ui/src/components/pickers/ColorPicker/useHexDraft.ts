import { useState } from 'react';
import type { ChangeEvent, KeyboardEvent } from 'react';
import { parseHex } from './colorModel';

export interface HexDraft {
  /** Text in the field: the typed draft, else the current colour. */
  text: string;
  /** True once an unparseable draft has been left or submitted. */
  invalid: boolean;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
  onBlur: () => void;
  onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
  /** Drops the draft so the field shows `value` again (after a swatch pick). */
  reset: () => void;
}

/** Enter settles the draft and confirms the colour it settled on, if any. */
const enterHandler =
  (settle: () => string | null, confirm?: (hex: string) => void) =>
  (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.nativeEvent.isComposing || event.key !== 'Enter') {
      return;
    }
    event.preventDefault();
    const hex = settle();
    if (hex) {
      confirm?.(hex);
    }
  };

/** Typed hex: valid text commits live; invalid text shows an error once left or submitted. */
export function useHexDraft(
  value: string,
  commit: (hex: string) => void,
  confirm?: (hex: string) => void,
): HexDraft {
  const [draft, setDraft] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  /** Ends the draft; returns the colour it settled on, or null when the draft is invalid. */
  const settle = (): string | null => {
    const hex = draft === null ? parseHex(value) : parseHex(draft);
    if (draft === null || hex !== null) {
      setDraft(null);
      setTouched(false);
    } else {
      setTouched(true);
    }
    return hex;
  };
  const onChange = (event: ChangeEvent<HTMLInputElement>): void => {
    const text = event.target.value;
    const hex = parseHex(text);
    setDraft(text);
    setTouched(false);
    if (hex) {
      commit(hex);
    }
  };
  const onKeyDown = enterHandler(settle, confirm);
  const onBlur = (): void => {
    settle();
  };
  const reset = (): void => {
    setDraft(null);
    setTouched(false);
  };
  return { text: draft ?? value, invalid: touched, onChange, onBlur, onKeyDown, reset };
}
