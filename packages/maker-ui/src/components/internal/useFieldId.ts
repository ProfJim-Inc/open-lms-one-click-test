import { useId } from 'react';

/** The caller's id, or a stable generated one. */
export function useFieldId(id: string | undefined): string {
  const autoId = useId();
  return id ?? autoId;
}
