// The standard string form (xAPI Data 4.4). Variant 2 is only recommended there, so any variant passes.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAILTO = /^mailto:[^\s@?#<>"]+@[^\s@?#<>"]+$/;
const SHA1_HEX = /^[0-9a-f]{40}$/i;
const SHA2_HEX = /^(?:[0-9a-f]{56}|[0-9a-f]{64}|[0-9a-f]{96}|[0-9a-f]{128})$/i;
// type "/" subtype, then parameters: RFC 6838 restricted names.
const MEDIA_TYPE = /^[A-Za-z0-9][\w!#$&^.+-]*\/[A-Za-z0-9][\w!#$&^.+-]*(?:\s*;.*)?$/;

export function isUuid(value: string): boolean {
  return UUID.test(value);
}

/** `mailto:` and one address (xAPI Data 2.4.2.3). */
export function isMailtoIri(value: string): boolean {
  return MAILTO.test(value);
}

/** Hex of a SHA-1 digest: forty digits (xAPI Data 2.4.2.3). */
export function isSha1Hex(value: string): boolean {
  return SHA1_HEX.test(value);
}

/** Hex of a SHA-224, SHA-256, SHA-384 or SHA-512 digest (xAPI Data 2.4.11). */
export function isSha2Hex(value: string): boolean {
  return SHA2_HEX.test(value);
}

export function isMediaType(value: string): boolean {
  return MEDIA_TYPE.test(value);
}
