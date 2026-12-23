const HOME = '/';
const BASE = 'http://lms.invalid';

/**
 * The page to open after sign-in: a path of this app, or the home page. Anything a browser could
 * read as another site is refused, and so are the sign-in routes themselves.
 */
export function safeReturnTo(value: string | null | undefined): string {
  if (!value?.startsWith('/') || !URL.canParse(value, BASE)) {
    return HOME;
  }
  const url = new URL(value, BASE);
  const path = url.pathname + url.search;
  // "/.//evil.example" parses to a path that starts with two slashes, which is another site.
  const leaves = url.origin !== BASE || path.startsWith('//');
  return leaves || /^\/auth(\/|$)/i.test(url.pathname) ? HOME : path;
}
