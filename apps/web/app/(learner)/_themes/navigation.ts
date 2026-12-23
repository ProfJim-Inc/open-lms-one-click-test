import type { Section } from './types';

/** The learner menu. Every theme draws these same items, in its own way. */
export const NAVIGATION: readonly { section: Section; label: string; href: string }[] = [
  { section: 'home', label: 'Home', href: '/' },
  { section: 'courses', label: 'Courses', href: '/courses' },
  { section: 'settings', label: 'Settings', href: '/settings' },
];

export interface OpenSection {
  section: Section;
  /** For `aria-current`: the page itself, or `true` for a page opened from that menu item. */
  current: 'page' | 'true';
}

/** Which menu item an address belongs to. Skills open from the home. */
export function openSection(pathname: string): OpenSection | null {
  if (pathname.startsWith('/skills/')) {
    return { section: 'home', current: 'true' };
  }
  // Where a provider sends the person back to, after a sign-in that Settings started.
  if (pathname.startsWith('/connections/')) {
    return { section: 'settings', current: 'true' };
  }
  const found = NAVIGATION.find(
    ({ href }) => pathname === href || (href !== '/' && pathname.startsWith(`${href}/`)),
  );
  return found
    ? { section: found.section, current: found.href === pathname ? 'page' : 'true' }
    : null;
}
