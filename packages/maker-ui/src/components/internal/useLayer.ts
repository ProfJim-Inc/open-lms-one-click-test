import { useCallback, useEffect, useId } from 'react';
import { isTopLayer, pushLayer, removeLayer } from './overlayStack';

/** Registers a modal layer while `active`; `isTop()` says whether it is the topmost one. */
export function useLayer(active: boolean): () => boolean {
  const id = useId();
  useEffect(() => {
    if (!active) {
      return undefined;
    }
    pushLayer(id);
    return () => removeLayer(id);
  }, [active, id]);
  return useCallback(() => isTopLayer(id), [id]);
}
