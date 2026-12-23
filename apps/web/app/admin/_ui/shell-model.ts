import type { ShellLayout } from '@open-lms/maker-ui';
import { ADMIN_HOME, type AdminIconName } from '../_menu/menu';

/** Everything the shell draws, as plain data the server hands to the browser. */
export interface ShellData {
  person: ShellPerson;
  groups: readonly ShellGroup[];
  signOutPath: string | null;
  /** The layout to draw before the browser has measured itself. */
  initialLayout: ShellLayout;
}

export interface ShellPerson {
  name: string;
  email: string;
  /** Role names as shown to people, such as "IT admin". */
  roles: readonly string[];
}

export interface ShellEntry {
  key: string;
  label: string;
  path: string;
  icon: AdminIconName;
  summary: string;
  /** A section's pages, drawn as tabs on each of them; the rail links to the first. */
  tabs?: readonly ShellEntry[];
}

export interface ShellPage {
  key: string;
  path: string;
}

export interface ShellGroup {
  key: string;
  label: string;
  entries: readonly ShellEntry[];
}

export const MAIN_ID = 'admin-main';
export const LAYOUT_COOKIE = 'lms_shell_layout';
export const SHELL_LAYOUTS: readonly ShellLayout[] = ['phone', 'rail', 'full'];

// The admin home sits above every page, so only its own address marks it as current.
const within = (pathname: string, path: string): boolean =>
  pathname === path || (path !== ADMIN_HOME && pathname.startsWith(`${path}/`));

/** The entry the address belongs to: the longest path it sits under, a section's tabs included. */
export function activeKeyFor(
  pathname: string,
  entries: readonly (ShellPage & { tabs?: readonly ShellPage[] })[],
): string | undefined {
  const pages = entries.flatMap((entry) => [
    entry,
    ...(entry.tabs ?? []).map((tab) => ({ key: entry.key, path: tab.path })),
  ]);
  const matches = pages.filter((entry) => within(pathname, entry.path));
  matches.sort((a, b) => b.path.length - a.path.length);
  return matches[0]?.key;
}

const YEAR_SECONDS = 31_536_000;

/** Remembers a display choice for the next visit. It decides what is drawn, never what is allowed. */
export function rememberChoice(name: string, value: string): void {
  document.cookie = `${name}=${encodeURIComponent(value)}; path=/admin; max-age=${YEAR_SECONDS}; samesite=lax`;
}
