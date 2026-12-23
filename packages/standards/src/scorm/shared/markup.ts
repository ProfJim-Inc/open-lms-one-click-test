const SECTION_START = /<!--|<!\[CDATA\[|<\?|<!DOCTYPE/gi;

const SECTION_END: ReadonlyMap<string, string> = new Map([
  ['<!--', '-->'],
  ['<![CDATA[', ']]>'],
  ['<?', '?>'],
]);

export type MarkupScan = { doctype: true } | { doctype: false; markup: string };

/**
 * Walks the document once and returns it without comments, CDATA sections and processing
 * instructions, whose contents are literal text. A document type declaration anywhere else
 * stops the scan. Each section is found with indexOf, so the work stays linear on hostile input.
 */
export function scanMarkup(text: string): MarkupScan {
  const kept: string[] = [];
  let from = 0;
  SECTION_START.lastIndex = 0;
  for (let match = SECTION_START.exec(text); match !== null; match = SECTION_START.exec(text)) {
    const end = SECTION_END.get(match[0]);
    if (end === undefined) {
      return { doctype: true };
    }
    const close = text.indexOf(end, match.index + match[0].length);
    if (close === -1) {
      // Unterminated: the rest stays in, so nothing after this point is treated as literal.
      break;
    }
    kept.push(text.slice(from, match.index));
    from = close + end.length;
    SECTION_START.lastIndex = from;
  }
  kept.push(text.slice(from));
  return { doctype: false, markup: kept.join(' ') };
}
