import { useEffect, useState } from 'react';
import type { MakerExampleGroup } from '../../src/examples';

function decodeHash(hash: string): string | null {
  try {
    return decodeURIComponent(hash.slice(1));
  } catch {
    return null;
  }
}

/** Group named by the URL hash; a malformed, empty or unknown hash falls back to the first group. */
export function groupFromHash(
  hash: string,
  groups: readonly MakerExampleGroup[],
): MakerExampleGroup {
  const wanted = decodeHash(hash);
  return groups.find((g) => g === wanted) ?? groups[0] ?? 'Foundations';
}

/** Selected playground group, kept in sync with `location.hash`. */
export function useHashGroup(
  groups: readonly MakerExampleGroup[],
): [MakerExampleGroup, (g: MakerExampleGroup) => void] {
  const [group, setGroup] = useState(() => groupFromHash(location.hash, groups));
  useEffect(() => {
    const onHash = (): void => setGroup(groupFromHash(location.hash, groups));
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [groups]);
  return [group, (g) => (location.hash = g)];
}
