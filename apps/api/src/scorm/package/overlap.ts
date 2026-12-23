import { refuse } from './problems.js';
import { type PackageFile } from './zip.js';

/**
 * Refuses entries whose bytes overlap: a bomb that points many entries at the same packed data
 * unpacks to far more than the archive holds.
 */
export function refuseOverlaps(files: readonly PackageFile[]): void {
  const inOrder = [...files].sort((a, b) => a.headerOffset - b.headerOffset);
  let end = 0;
  for (const file of inOrder) {
    if (file.headerOffset < end) {
      refuse('zip_bomb', 'Files in the package overlap one another', file.name);
    }
    end = file.dataStart + file.packedSize;
  }
}
