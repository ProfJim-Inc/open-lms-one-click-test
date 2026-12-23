import { MAX_VIDEO_PARTS, VIDEO_PART_BYTES } from '@open-lms/contracts';

export type FileProblem = 'empty' | 'too_big' | 'quicktime' | 'not_video' | 'unreadable';

const FIRST_BYTES = 12;
const EBML = [0x1a, 0x45, 0xdf, 0xa3];
const LARGEST = VIDEO_PART_BYTES * MAX_VIDEO_PARTS;

const text = (bytes: Uint8Array): string => String.fromCharCode(...bytes);

/** The API's own first look, so a file it would refuse is refused before anything is sent. */
function kindOf(head: Uint8Array): 'video' | 'quicktime' | 'other' {
  if (EBML.every((byte, index) => head[index] === byte)) {
    return 'video';
  }
  if (head.length < FIRST_BYTES || text(head.subarray(4, 8)) !== 'ftyp') {
    return 'other';
  }
  return text(head.subarray(8, 12)) === 'qt  ' ? 'quicktime' : 'video';
}

/** What is wrong with a file, or null when it may be sent. It goes by the bytes, not the name. */
export async function problemWith(file: File): Promise<FileProblem | null> {
  if (file.size === 0) {
    return 'empty';
  }
  if (file.size > LARGEST) {
    return 'too_big';
  }
  let head: Uint8Array;
  try {
    head = new Uint8Array(await file.slice(0, FIRST_BYTES).arrayBuffer());
  } catch {
    return 'unreadable';
  }
  const kind = kindOf(head);
  if (kind === 'video') {
    return null;
  }
  return kind === 'quicktime' ? 'quicktime' : 'not_video';
}
