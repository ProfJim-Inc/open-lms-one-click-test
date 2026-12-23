import { IRI, LANGUAGE_TAG } from './formats.js';
import { type Check, data } from './problems.js';
import { at, objectAt, typed } from './shape.js';

/** A language map: RFC 5646 tags to strings (Data 4.2). */
export function checkLanguageMap(check: Check, path: string, value: unknown): void {
  const map = objectAt(check, path, value);
  if (map === undefined) {
    return;
  }
  for (const [key, text] of Object.entries(map)) {
    if (!LANGUAGE_TAG.test(key)) {
      check.report(
        at(path, key),
        'invalid-format',
        data('4.2'),
        `Expected ${LANGUAGE_TAG.name} as the key.`,
      );
    }
    typed(check, at(path, key), text, 'string');
  }
}

/**
 * Extensions: the keys must be IRIs (Data 4.1). The values are never looked at, so a null or a deep
 * structure in one is accepted: "An LRS MUST NOT reject a Statement based on the values of the
 * extensions map".
 */
export function checkExtensions(check: Check, path: string, value: unknown): void {
  const map = objectAt(check, path, value);
  if (map === undefined) {
    return;
  }
  for (const key of Object.keys(map)) {
    if (!IRI.test(key)) {
      check.report(
        at(path, key),
        'invalid-format',
        data('4.1'),
        'An extension key must be an IRI.',
      );
    }
  }
}
