const ENTITIES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/** Text made safe to put between tags or inside a quoted attribute. */
export const escapeHtml = (text: string): string =>
  text.replace(/[&<>"']/g, (character) => ENTITIES[character]);

// A line break in a header would let the text after it be read as another header.
const UNSAFE_IN_A_LINE = /[\p{Cc}\u2028\u2029]+/gu;

/** One line of plain text: control characters and line breaks become single spaces. */
export const oneLine = (text: string): string => text.replace(UNSAFE_IN_A_LINE, ' ').trim();

/** An http(s) address, or nothing: a mail never points an image at anything else. */
export function webUrl(value: string | undefined): string | undefined {
  const given = value?.trim() ?? '';
  return /^https?:\/\/[^/\s]/i.test(given) && URL.canParse(given) ? given : undefined;
}
