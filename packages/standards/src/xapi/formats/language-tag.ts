// RFC 5646 2.2.8: tags kept whole for compatibility, matched case-insensitively.
const GRANDFATHERED = new Set([
  'en-gb-oed',
  'i-ami',
  'i-bnn',
  'i-default',
  'i-enochian',
  'i-hak',
  'i-klingon',
  'i-lux',
  'i-mingo',
  'i-navajo',
  'i-pwn',
  'i-tao',
  'i-tay',
  'i-tsu',
  'sgn-be-fr',
  'sgn-be-nl',
  'sgn-ch-de',
  'art-lojban',
  'cel-gaulish',
  'no-bok',
  'no-nyn',
  'zh-guoyu',
  'zh-hakka',
  'zh-min',
  'zh-min-nan',
  'zh-xiang',
]);

// Far longer than any registered tag; it keeps a hostile one from being split.
const MAX_LENGTH = 256;
const SUBTAG = /^[a-z0-9]{1,8}$/;
const LANGUAGE = /^[a-z]{2,8}$/;
const EXTLANG = /^[a-z]{3}$/;
const SCRIPT = /^[a-z]{4}$/;
const REGION = /^(?:[a-z]{2}|\d{3})$/;
const VARIANT = /^(?:[a-z0-9]{5,8}|\d[a-z0-9]{3})$/;
const SINGLETON = /^[0-9a-wyz]$/;
const EXTENSION_PART = /^[a-z0-9]{2,8}$/;
const PRIVATE_USE = 'x';
const MAX_EXTLANGS = 3;
const SHORT_LANGUAGE = 3;

/** Walks the subtags from `start` while `pattern` matches, at most `limit` of them. */
function skip(
  subtags: readonly string[],
  start: number,
  pattern: RegExp,
  limit = Infinity,
): number {
  let at = start;
  while (at < subtags.length && at - start < limit && pattern.test(subtags[at] ?? '')) {
    at += 1;
  }
  return at;
}

function skipOne(subtags: readonly string[], at: number, pattern: RegExp): number {
  return skip(subtags, at, pattern, 1);
}

/** Extensions: a singleton followed by at least one subtag of two to eight characters. */
function skipExtensions(subtags: readonly string[], start: number): number | undefined {
  let at = start;
  while (at < subtags.length && SINGLETON.test(subtags[at] ?? '')) {
    const end = skip(subtags, at + 1, EXTENSION_PART);
    if (end === at + 1) {
      return undefined;
    }
    at = end;
  }
  return at;
}

function isPrivateUse(subtags: readonly string[], at: number): boolean {
  return subtags[at] === PRIVATE_USE && at + 1 < subtags.length;
}

function isLangtag(subtags: readonly string[]): boolean {
  const language = subtags[0] ?? '';
  if (!LANGUAGE.test(language)) {
    return false;
  }
  let at = language.length <= SHORT_LANGUAGE ? skip(subtags, 1, EXTLANG, MAX_EXTLANGS) : 1;
  at = skipOne(subtags, at, SCRIPT);
  at = skipOne(subtags, at, REGION);
  at = skip(subtags, at, VARIANT);
  const afterExtensions = skipExtensions(subtags, at);
  if (afterExtensions === undefined) {
    return false;
  }
  return afterExtensions === subtags.length || isPrivateUse(subtags, afterExtensions);
}

/**
 * True for a well-formed RFC 5646 language tag (section 2.1). Whether each subtag is registered is not
 * checked: xAPI Data 2.2 asks the LRS to validate the sequence of subtag lengths.
 */
export function isLanguageTag(value: string): boolean {
  if (value.length === 0 || value.length > MAX_LENGTH) {
    return false;
  }
  const lower = value.toLowerCase();
  if (GRANDFATHERED.has(lower)) {
    return true;
  }
  const subtags = lower.split('-');
  if (!subtags.every((subtag) => SUBTAG.test(subtag))) {
    return false;
  }
  return subtags[0] === PRIVATE_USE ? isPrivateUse(subtags, 0) : isLangtag(subtags);
}
