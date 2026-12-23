import type { ReactNode } from 'react';
import type { ShellLayout, ShellNavEntry, ShellNavMode, ShellNavSection } from './AppShell.types';

export interface LayoutMatches {
  phone: boolean;
  wide: boolean;
}

/** A forced mode wins; otherwise phone, then full when wide (`auto` only), else the rail. */
export function resolveLayout(mode: ShellNavMode, matches: LayoutMatches): ShellLayout {
  if (mode !== 'auto' && mode !== 'compact') {
    return mode;
  }
  if (matches.phone) {
    return 'phone';
  }
  return mode === 'auto' && matches.wide ? 'full' : 'rail';
}

/** A nav entry that holds pages rather than linking to one. */
export const isNavSection = (entry: ShellNavEntry): entry is ShellNavSection => 'items' in entry;

/** Whether the current page is one of the section's pages. */
export const sectionHolds = (section: ShellNavSection, activeKey: string | undefined): boolean =>
  section.items.some((item) => item.key === activeKey);

/** Largest count drawn in a badge before it reads "99+". */
export const MAX_BADGE = 99;

/** Badge text: numbers capped at "99+"; strings pass through. */
export function badgeText(count: number | string): string {
  if (typeof count === 'string') {
    return count;
  }
  return count > MAX_BADGE ? `${MAX_BADGE}+` : String(count);
}

/** Splits the account off the topbar slots when it belongs at the sidebar's foot (never on phone). */
export function placeAccount<T extends { account?: ReactNode }>(
  slots: T,
  placement: 'topbar' | 'rail',
  layout: ShellLayout,
): { topbar: T; foot: ReactNode } {
  if (placement === 'topbar' || layout === 'phone') {
    return { topbar: slots, foot: null };
  }
  return { topbar: { ...slots, account: undefined }, foot: slots.account ?? null };
}
