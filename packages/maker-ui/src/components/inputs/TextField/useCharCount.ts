import { useState } from 'react';
import type { ChangeEvent, InputHTMLAttributes } from 'react';

type Value = InputHTMLAttributes<HTMLInputElement>['value'];

function lengthOf(value: Value): number {
  return value === undefined || value === null ? 0 : String(value).length;
}

/** Tracks the value length for the counter, controlled or not. */
export function useCharCount(
  value: Value,
  defaultValue: Value,
  onChange?: (event: ChangeEvent<HTMLInputElement>) => void,
): [number, (event: ChangeEvent<HTMLInputElement>) => void] {
  const [uncontrolled, setUncontrolled] = useState(lengthOf(defaultValue));
  const handle = (event: ChangeEvent<HTMLInputElement>): void => {
    setUncontrolled(event.target.value.length);
    onChange?.(event);
  };
  return [value === undefined ? uncontrolled : lengthOf(value), handle];
}
