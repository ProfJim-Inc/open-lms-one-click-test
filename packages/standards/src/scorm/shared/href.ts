export type HrefRefusal =
  | 'empty'
  | 'control-character'
  | 'backslash'
  | 'external'
  | 'web-address'
  | 'absolute-path'
  | 'escapes-package'
  | 'colon-in-path'
  | 'too-long'
  | 'encoded-traversal'
  | 'bad-encoding';

export type HrefResult = { ok: true; href: string } | { ok: false; reason: HrefRefusal };

const ESCAPES: HrefRefusal = 'escapes-package';
// Removing a leading "./" would turn "./javascript:x" into a scheme, and "C:" is a drive on Windows.
const COLON: HrefRefusal = 'colon-in-path';
// Longer than any real path, and it stops many files from each repeating one enormous xml:base.
const MAX_LENGTH = 2000;

// Built from code points so the pattern itself holds no control characters.
const CONTROL_CHARACTER = new RegExp(`[${String.fromCharCode(0)}-${String.fromCharCode(31)}\\x7f]`);
const SCHEME = /^[a-zA-Z][a-zA-Z0-9+.-]*:/;
const WEB = /^(?:https?:)?\/\//i;
// One decoding must be enough: a name that is still encoded afterwards is hiding something.
const STILL_ENCODED = /%[0-9a-f]{2}/i;
const UNSAFE_WHEN_DECODED = /[/\\]/;

function refuse(reason: HrefRefusal): HrefResult {
  return { ok: false, reason };
}

/** Checked for the href and for each xml:base on its own: a base must not hide what the href is. */
function partRefusal(part: string): HrefRefusal | undefined {
  if (CONTROL_CHARACTER.test(part)) {
    return 'control-character';
  }
  if (part.includes('\\')) {
    return 'backslash';
  }
  if (SCHEME.test(part) || part.startsWith('//')) {
    return WEB.test(part) ? 'web-address' : 'external';
  }
  return part.startsWith('/') ? 'absolute-path' : undefined;
}

// Some file systems drop trailing dots and spaces from a name, which turns ".. " into "..".
const ONLY_DOTS_AND_SPACES = /^[. ]+$/;

function actsAsParent(segment: string): boolean {
  return segment !== '.' && segment !== '..' && ONLY_DOTS_AND_SPACES.test(segment);
}

function hidesTraversal(decoded: string): boolean {
  return (
    decoded === '.' ||
    decoded === '..' ||
    UNSAFE_WHEN_DECODED.test(decoded) ||
    CONTROL_CHARACTER.test(decoded) ||
    STILL_ENCODED.test(decoded)
  );
}

function segmentRefusal(segment: string): HrefRefusal | undefined {
  if (actsAsParent(segment)) {
    return ESCAPES;
  }
  if (segment.includes(':')) {
    return COLON;
  }
  if (!segment.includes('%')) {
    return undefined;
  }
  let decoded: string;
  try {
    decoded = decodeURIComponent(segment);
  } catch {
    return 'bad-encoding';
  }
  if (hidesTraversal(decoded)) {
    return 'encoded-traversal';
  }
  if (decoded.includes(':')) {
    return COLON;
  }
  return actsAsParent(decoded) ? ESCAPES : undefined;
}

function normalisePath(path: string): HrefResult {
  const kept: string[] = [];
  for (const segment of path.split('/')) {
    const refusal = segmentRefusal(segment);
    if (refusal !== undefined) {
      return refuse(refusal);
    }
    if (segment === '..') {
      if (kept.pop() === undefined) {
        return refuse(ESCAPES);
      }
    } else if (segment !== '' && segment !== '.') {
      kept.push(segment);
    }
  }
  return kept.length === 0 ? refuse('empty') : { ok: true, href: kept.join('/') };
}

function suffixStart(href: string): number {
  const found = href.search(/[?#]/);
  return found === -1 ? href.length : found;
}

function pathOf(part: string): string {
  return part.slice(0, suffixStart(part));
}

function directoryOf(path: string): string {
  return path.slice(0, path.lastIndexOf('/') + 1);
}

/**
 * Builds a launch or file path from the `xml:base` values (manifest, resources, resource, in that
 * order) and the `href`, and refuses anything that would not stay inside the package. Follows
 * XML Base: each value is resolved against the one before it, so the last segment of a base
 * that does not end in a slash is replaced.
 */
export function resolvePackageHref(bases: readonly string[], href: string): HrefResult {
  const parts = [...bases, href].map((part) => part.trim());
  if (parts.reduce((total, part) => total + part.length, 0) > MAX_LENGTH) {
    return refuse('too-long');
  }
  // A web address is the mildest refusal, so it is reported only when nothing else is wrong.
  const refusals = parts.map(partRefusal).filter((refusal) => refusal !== undefined);
  const unsafe = refusals.find((refusal) => refusal !== 'web-address') ?? refusals[0];
  if (unsafe !== undefined) {
    return refuse(unsafe);
  }
  const target = parts.at(-1) ?? '';
  if (pathOf(target) === '') {
    return refuse('empty');
  }
  const base = parts.slice(0, -1).reduce((path, part) => directoryOf(path) + pathOf(part), '');
  const joined = directoryOf(base) + target;
  const cut = suffixStart(joined);
  const path = normalisePath(joined.slice(0, cut));
  return path.ok ? { ok: true, href: path.href + joined.slice(cut) } : path;
}

function splitFragment(text: string): [string, string | undefined] {
  const at = text.indexOf('#');
  return at === -1 ? [text, undefined] : [text.slice(0, at), text.slice(at + 1)];
}

/**
 * Adds an item's `parameters` to its launch href. SCORM 1.2 only says the parameters are passed at
 * launch, so this follows the algorithm SCORM 2004 later wrote down.
 */
export function withParameters(href: string, parameters: string | null): string {
  const cleaned = (parameters ?? '').trim().replace(/^[?&]+/, '');
  if (cleaned === '') {
    return href;
  }
  const [base, fragment] = splitFragment(href);
  const [query, extraFragment] = splitFragment(cleaned);
  if (query === '') {
    return fragment === undefined ? `${base}#${extraFragment}` : href;
  }
  const withQuery = `${base}${base.includes('?') ? '&' : '?'}${query}`;
  const finalFragment = fragment ?? extraFragment;
  return finalFragment === undefined ? withQuery : `${withQuery}#${finalFragment}`;
}
