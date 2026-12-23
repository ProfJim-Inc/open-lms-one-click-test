import { resolvePackageHref } from '../../scorm/shared/href.js';
import { isWebUrl } from '../../xapi/formats/iri.js';
import { LAUNCH_PARAMETER_NAMES } from '../vocabulary.js';
import { type Cmi5AuLocation, type Cmi5CourseErrorCode } from './types.js';

export type LocationResult =
  | { ok: true; location: Cmi5AuLocation }
  | { ok: false; code: Cmi5CourseErrorCode; message: string };

const SCHEME = /^([A-Za-z][A-Za-z0-9+.-]*):/;
const WEB_SCHEMES = new Set(['http', 'https']);
// Schemes that run code or read the learner's machine instead of loading content.
const UNSAFE_SCHEMES = new Set([
  'javascript',
  'vbscript',
  'data',
  'file',
  'blob',
  'about',
  'filesystem',
]);
const UNSAFE = 'unsafe-url';

function decodedName(part: string): string {
  const name = part.split('=')[0] ?? '';
  try {
    return decodeURIComponent(name.replace(/\+/g, ' '));
  } catch {
    return name;
  }
}

/** The names in the url's query that cmi5 adds at launch (8.1: they must not collide). */
export function collidingNames(url: string): string[] {
  const start = url.indexOf('?');
  if (start === -1) {
    return [];
  }
  const end = url.indexOf('#', start);
  const query = url.slice(start + 1, end === -1 ? undefined : end);
  const names = query.split('&').map(decodedName);
  return LAUNCH_PARAMETER_NAMES.filter((reserved) => names.includes(reserved));
}

function absolute(url: string, scheme: string): LocationResult {
  // One letter is a Windows drive, not a scheme.
  if (UNSAFE_SCHEMES.has(scheme) || scheme.length === 1) {
    return { ok: false, code: UNSAFE, message: `The url "${url}" does not load content.` };
  }
  if (!WEB_SCHEMES.has(scheme)) {
    return { ok: true, location: { kind: 'unsupported', url } };
  }
  return isWebUrl(url)
    ? { ok: true, location: { kind: 'external', url } }
    : { ok: false, code: UNSAFE, message: `The url "${url}" is not a usable web address.` };
}

/**
 * Where an AU url points (13.1.4): inside the package, checked with the same rules as SCORM hrefs, or
 * to an absolute web address. A course structure uploaded without a package has only absolute urls
 * (14.2).
 */
export function readLocation(url: string, packaged: boolean): LocationResult {
  const scheme = SCHEME.exec(url)?.[1]?.toLowerCase();
  if (scheme !== undefined) {
    return absolute(url, scheme);
  }
  if (!packaged) {
    return {
      ok: false,
      code: 'relative-url-without-package',
      message: `The url "${url}" is relative, and a course structure without a package needs absolute urls.`,
    };
  }
  const resolved = resolvePackageHref([], url);
  return resolved.ok
    ? { ok: true, location: { kind: 'package', href: resolved.href } }
    : {
        ok: false,
        code: UNSAFE,
        message: `The url "${url}" is not a safe path in the package (${resolved.reason}).`,
      };
}
