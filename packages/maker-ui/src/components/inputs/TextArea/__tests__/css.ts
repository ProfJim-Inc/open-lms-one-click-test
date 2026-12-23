const escaped = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// An at-rule and the rules it holds, one level deep, which is all the styles here use.
const AT_RULE = /@[^{}]+\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g;

const styleText = (): string =>
  Array.from(document.querySelectorAll('style'))
    .map((node) => node.textContent ?? '')
    .join('\n');

const bodiesIn = (css: string, element: Element, suffix: string): string =>
  [...element.classList]
    .flatMap((cls) => [
      ...css.matchAll(new RegExp(`\\.${escaped(cls)}${escaped(suffix)}\\{([^}]*)\\}`, 'g')),
    ])
    .map(([, body]) => body ?? '')
    .join('');

/**
 * What the element's own class declares under `suffix`, outside any at-rule: '' for the element
 * itself, ':hover' for a state, '::-webkit-scrollbar' for a part.
 */
export const ruleOf = (element: Element, suffix = ''): string =>
  bodiesIn(styleText().replace(AT_RULE, ''), element, suffix);

/** The same, inside an at-rule such as '@media (forced-colors: active)'. */
export function ruleWithin(element: Element, atRule: string, suffix = ''): string {
  const blocks = (styleText().match(AT_RULE) ?? []).filter((block) => block.startsWith(atRule));
  return bodiesIn(blocks.join('\n'), element, suffix);
}

/** The property names a rule body declares. */
export const declared = (body: string): string[] =>
  body
    .split(';')
    .filter(Boolean)
    .map((declaration) => declaration.slice(0, declaration.indexOf(':')).trim());
