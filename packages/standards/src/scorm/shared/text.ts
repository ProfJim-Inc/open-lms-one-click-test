import { decodeEntities } from './entities.js';

export type RawNode = Record<string, unknown>;

const TEXT_KEY = '#text';
export const CDATA_KEY = '#cdata';

export interface TextPart {
  /** True for CDATA, which is taken as written. Other text still has its references. */
  literal: boolean;
  value: string;
}

export function textPart(node: RawNode): TextPart | undefined {
  if (TEXT_KEY in node) {
    return { literal: false, value: String(node[TEXT_KEY]) };
  }
  if (CDATA_KEY in node) {
    const parts = node[CDATA_KEY] as RawNode[];
    return { literal: true, value: parts.map((part) => String(part[TEXT_KEY] ?? '')).join('') };
  }
  return undefined;
}

export function joined(parts: readonly TextPart[]): string {
  return parts.map((part) => (part.literal ? part.value : decodeEntities(part.value))).join('');
}

const WHITE_SPACE = ' \t\r\n';

/** A loop, because a pattern anchored at the end rescans every run of spaces inside the text. */
function withoutTypedEnd(value: string): string {
  let end = value.length;
  while (end > 0 && WHITE_SPACE.includes(value.charAt(end - 1))) {
    end -= 1;
  }
  return value.slice(0, end);
}

export function exactText(parts: readonly TextPart[]): string {
  const last = parts.length - 1;
  const edged = parts.map((part, index) => {
    if (part.literal) {
      return part;
    }
    const start = index === 0 ? part.value.replace(/^[ \t\r\n]+/, '') : part.value;
    return { literal: false, value: index === last ? withoutTypedEnd(start) : start };
  });
  return joined(edged);
}
