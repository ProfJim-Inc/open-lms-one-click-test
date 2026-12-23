const TITLE_LENGTH = 300;

/** A title as it is stored: one line, not too long, and never empty. */
export function titleOf(text: string | null | undefined): string {
  const plain = (text ?? '').replace(/\p{Cc}+/gu, ' ').trim();
  return Array.from(plain).slice(0, TITLE_LENGTH).join('') || 'Untitled';
}
