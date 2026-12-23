// RFC 3987 never allows these in an IRI. Built from code points so the pattern holds no control characters.
const FORBIDDEN = new RegExp(
  `[\\s<>"{}|\\\\^\`${String.fromCharCode(0)}-${String.fromCharCode(31)}\\x7f-\\x9f]`,
  'u',
);
const SCHEME = /^[A-Za-z][A-Za-z0-9+.-]*:/;
const BROKEN_PERCENT = /%(?![0-9A-Fa-f]{2})/;
const NOT_ASCII = /[^\x20-\x7e]/;
const WEB = /^https?:\/\/[^/?#]+/i;

/**
 * An absolute IRI: a scheme, a colon and something after it, with no character RFC 3987 refuses.
 * Best effort, as xAPI Data 2.2 allows: it does not parse every part of the grammar.
 */
export function isIri(value: string): boolean {
  const scheme = SCHEME.exec(value);
  return (
    scheme !== null &&
    value.length > scheme[0].length &&
    !FORBIDDEN.test(value) &&
    !BROKEN_PERCENT.test(value)
  );
}

/** An absolute URI: an IRI written in ASCII only. */
export function isUri(value: string): boolean {
  return isIri(value) && !NOT_ASCII.test(value);
}

/** An absolute http or https URL with a host. */
export function isWebUrl(value: string): boolean {
  return isUri(value) && WEB.test(value);
}
