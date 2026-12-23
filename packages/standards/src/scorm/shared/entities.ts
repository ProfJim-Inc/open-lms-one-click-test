const PREDEFINED: ReadonlyMap<string, string> = new Map([
  ['amp', '&'],
  ['lt', '<'],
  ['gt', '>'],
  ['quot', '"'],
  ['apos', "'"],
]);

const REFERENCE = /&(?:#0*(\d{1,7})|#[xX]0*([0-9a-fA-F]{1,6})|([a-z]+));/g;
const ANY_REFERENCE = /&([^;&<\s]*)(;?)/g;
const DECIMAL = /^#(\d+)$/;
const HEXADECIMAL = /^#[xX]([0-9a-fA-F]+)$/;

function isXmlCharacter(code: number): boolean {
  return (
    code === 0x9 ||
    code === 0xa ||
    code === 0xd ||
    (code >= 0x20 && code <= 0xd7ff) ||
    (code >= 0xe000 && code <= 0xfffd) ||
    (code >= 0x10000 && code <= 0x10ffff)
  );
}

function characterReference(code: number, original: string): string {
  return isXmlCharacter(code) ? String.fromCodePoint(code) : original;
}

function isValidReference(body: string): boolean {
  if (PREDEFINED.has(body)) {
    return true;
  }
  const decimal = DECIMAL.exec(body);
  if (decimal !== null) {
    return isXmlCharacter(Number(decimal[1]));
  }
  const hexadecimal = HEXADECIMAL.exec(body);
  return hexadecimal !== null && isXmlCharacter(Number.parseInt(hexadecimal[1] ?? '', 16));
}

/**
 * The first reference that is not well formed, if any. Without a DTD only the five predefined
 * names exist, and a character reference must name an XML character. Give it the document
 * without comments, CDATA and processing instructions, where an ampersand is plain text.
 */
export function badReference(markup: string): string | undefined {
  ANY_REFERENCE.lastIndex = 0;
  for (let match = ANY_REFERENCE.exec(markup); match !== null; match = ANY_REFERENCE.exec(markup)) {
    if (match[2] !== ';' || !isValidReference(match[1] ?? '')) {
      return match[0];
    }
  }
  return undefined;
}

/**
 * Decodes only the five predefined XML entities and numeric character references, one character
 * each, so nothing can expand. `parseXml` refuses any other reference before this is called.
 */
export function decodeEntities(text: string): string {
  if (!text.includes('&')) {
    return text;
  }
  return text.replace(REFERENCE, (original, decimal?: string, hex?: string, name?: string) => {
    if (decimal !== undefined) {
      return characterReference(Number.parseInt(decimal, 10), original);
    }
    if (hex !== undefined) {
      return characterReference(Number.parseInt(hex, 16), original);
    }
    return PREDEFINED.get(name ?? '') ?? original;
  });
}
