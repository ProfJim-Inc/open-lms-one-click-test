export const MAKER_FONT_FAMILY = 'Inter';

/** Family the bundled `@fontsource-variable/inter` face declares. */
export const MAKER_BUNDLED_FONT_FAMILY = 'Inter Variable';

/**
 * Puts the bundled face ahead of `stack`. The vendored tokens stay verbatim, so the face the
 * package ships is prepended here; "Inter" stays next so a self-served face named Inter still wins.
 */
export function withBundledFont(stack: string): string {
  return `"${MAKER_BUNDLED_FONT_FAMILY}", ${stack}`;
}

// Inter's variable font covers every Maker weight, including the 450 "book" weight that has no
// static Inter file, so one face replaces a face per weight.
const VARIABLE_FILE = 'InterVariable.woff2';
const VARIABLE_WEIGHTS = '100 900';

/**
 * `@font-face` CSS for Inter's variable woff2, served from `baseUrl`. Pass `family` to declare the
 * face under another name, e.g. to match a theme whose font stack leads with a different family.
 */
export function makerFontFaces(baseUrl: string, family: string = MAKER_FONT_FAMILY): string {
  const base = baseUrl.replace(/\/+$/, '');
  return [
    '@font-face {',
    `  font-family: "${family}";`,
    `  src: url("${base}/${VARIABLE_FILE}") format("woff2");`,
    `  font-weight: ${VARIABLE_WEIGHTS};`,
    '  font-style: normal;',
    '  font-display: swap;',
    '}',
  ].join('\n');
}
