import { DEFAULT_PICTURES } from './defaults';

/** What a course's picture is chosen from. */
export interface Pictured {
  title: string;
  thumbnailUrl: string | null;
}

const FNV_START = 0x811c9dc5;
const FNV_PRIME = 0x01000193;

// FNV-1a, because names in a library differ by a word or a number ("…, part 2") and a plain sum
// of letters would give such neighbours the same picture.
function numberOf(text: string): number {
  let hash = FNV_START;
  for (const letter of text) {
    hash = Math.imul(hash ^ (letter.codePointAt(0) ?? 0), FNV_PRIME);
  }
  return hash >>> 0;
}

/**
 * The picture of a course that has none of its own. It is picked from the name alone, so the
 * course shows the same one before it is saved, in the list and on its own page.
 */
export function defaultPictureOf(title: string): string {
  const name = title.trim().toLowerCase();
  return DEFAULT_PICTURES[numberOf(name) % DEFAULT_PICTURES.length] ?? '';
}

/** The picture of a course: its own when it has one, else one of the default pictures. */
export const pictureOf = ({ title, thumbnailUrl }: Pictured): string =>
  thumbnailUrl ?? defaultPictureOf(title);
