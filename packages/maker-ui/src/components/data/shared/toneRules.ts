import type { CSSObject } from '@mui/material/styles';

export interface ToneColours {
  bg: string;
  fg: string;
  /** Drawn as a 1px inset edge. */
  border?: string;
}

/** One `&[data-tone="…"]` rule per tone, so components switch colour by attribute. */
export function toneRules(tones: Readonly<Record<string, ToneColours>>): CSSObject {
  const rules: CSSObject = {};
  for (const [tone, { bg, fg, border }] of Object.entries(tones)) {
    rules[`&[data-tone="${tone}"]`] = {
      background: bg,
      color: fg,
      ...(border ? { boxShadow: `inset 0 0 0 1px ${border}` } : {}),
    };
  }
  return rules;
}
