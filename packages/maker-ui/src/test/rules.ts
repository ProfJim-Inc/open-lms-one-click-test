function reaches(element: Element, selector: string): boolean {
  try {
    return element.matches(selector);
  } catch {
    // A selector jsdom cannot parse, such as one ending in a pseudo-element.
    return false;
  }
}

const isStyleRule = (rule: CSSRule): rule is CSSStyleRule => 'selectorText' in rule;
const isMediaRule = (rule: CSSRule): rule is CSSMediaRule => 'media' in rule && 'cssRules' in rule;
const allRules = (): CSSRule[] => [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules]);

/** The queries of every media rule that styles the element: jsdom applies none, so tests read them. */
export function mediaQueriesFor(element: Element): string[] {
  return allRules()
    .filter(isMediaRule)
    .filter((rule) =>
      [...rule.cssRules].some(
        (inner) => isStyleRule(inner) && reaches(element, inner.selectorText),
      ),
    )
    .map((rule) => rule.media.mediaText);
}

/** What the rules outside any media query declare for the element, later rules winning. */
export function declarationsFor(element: Element): Record<string, string> {
  const declared: Record<string, string> = {};
  const matching = allRules()
    .filter(isStyleRule)
    .filter((rule) => reaches(element, rule.selectorText));
  for (const { style } of matching) {
    // The parser's declaration has a length and indexes, but no iterator.
    for (const name of Array.from({ length: style.length }, (_, index) => style[index] ?? '')) {
      declared[name] = style.getPropertyValue(name);
    }
  }
  return declared;
}
