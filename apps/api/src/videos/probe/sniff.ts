/** How many bytes the first look needs. */
export const SNIFF_BYTES = 12;

const EBML = Buffer.from([0x1a, 0x45, 0xdf, 0xa3]);

/**
 * The container the first bytes announce, before anything is stored. Only a first look: the
 * whole file is read back and checked once it is complete.
 */
export function sniffContainer(head: Buffer): 'mp4' | 'webm' | undefined {
  if (head.length >= 4 && head.subarray(0, 4).equals(EBML)) {
    return 'webm';
  }
  if (head.length >= SNIFF_BYTES && head.toString('latin1', 4, 8) === 'ftyp') {
    return head.toString('latin1', 8, 12) === 'qt  ' ? undefined : 'mp4';
  }
  return undefined;
}
