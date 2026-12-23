import { useCallback, useState } from 'react';

export interface ControllableOptions<T> {
  value: T | undefined;
  defaultValue: T;
  onChange?: (next: T) => void;
}

/** Controlled when `value` is defined, otherwise keeps its own state. */
export function useControllableState<T>({
  value,
  defaultValue,
  onChange,
}: ControllableOptions<T>): [T, (next: T) => void] {
  const [inner, setInner] = useState<T>(defaultValue);
  const controlled = value !== undefined;
  const current = controlled ? value : inner;
  const set = useCallback(
    (next: T) => {
      if (!controlled) {
        setInner(next);
      }
      onChange?.(next);
    },
    [controlled, onChange],
  );
  return [current, set];
}
