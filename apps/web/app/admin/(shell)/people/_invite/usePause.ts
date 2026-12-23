import { useEffect, useState } from 'react';

/** Whether `value` has stayed the same for `ms`. */
export function usePause(value: string, ms: number): boolean {
  const [rested, setRested] = useState<string | null>(value);
  useEffect(() => {
    const timer = setTimeout(() => setRested(value), ms);
    return () => {
      clearTimeout(timer);
      // Else a letter typed and taken back would count as rested at once.
      setRested(null);
    };
  }, [value, ms]);
  return rested === value;
}
