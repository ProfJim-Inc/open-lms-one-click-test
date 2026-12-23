import type { CSSProperties, ElementType, HTMLAttributes, MouseEvent, ReactNode, Ref } from 'react';

/** How the shell is drawn: phone bar + drawer, icon rail, or full sidebar. */
export type ShellLayout = 'phone' | 'rail' | 'full';

/** `auto` picks phone, rail or full from the viewport; `compact` picks phone or rail; the others force one. */
export type ShellNavMode = 'auto' | 'compact' | ShellLayout;

export interface ShellNavItem {
  /** Stable key; matched against `activeKey`. */
  key: string;
  /** Visible name; also the link's accessible name. */
  label: string;
  href: string;
  /** Decorative glyph drawn in the item tile. */
  icon: ReactNode;
  /** Badge after the label (on the tile in the rail); numbers over 99 show "99+". */
  count?: number | string;
  /** Spoken in place of the bare count, "6 to review". */
  countLabel?: string;
  /** A gold dot on the tile (v14 `.item .dot`): something here needs a look. Spoken as `dot`. */
  dot?: string;
  /** Runs on click, before the drawer closes (client routing). */
  onClick?: (event: MouseEvent<HTMLElement>) => void;
  /** One line under the label, shown in a section flyout. */
  description?: string;
}

/** A section of pages: a flyout beside the rail, a list under its row elsewhere. */
export interface ShellNavSection {
  key: string;
  label: string;
  /** Decorative glyph drawn in the item tile. */
  icon: ReactNode;
  items: readonly ShellNavItem[];
}

export type ShellNavEntry = ShellNavItem | ShellNavSection;

export interface ShellNavGroup {
  key: string;
  /** Eyebrow heading in the full sidebar; spoken only in the rail. */
  label?: string;
  items: readonly ShellNavEntry[];
}

export interface AppShellLabels {
  /** Name of the `nav` landmark. */
  nav: string;
  skip: string;
  openMenu: string;
  closeMenu: string;
  /** Name of the phone drawer dialog. */
  menu: string;
}

export interface AppShellProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  nav: readonly ShellNavGroup[];
  /** Key of the current page's item; it gets `aria-current="page"`. */
  activeKey?: string;
  /** Element for nav links, such as a router Link. Defaults to `a`. */
  linkComponent?: ElementType;
  /** Lockup at the top of the sidebar and in the phone bar. */
  brand?: ReactNode;
  /** Topbar title area. */
  title?: ReactNode;
  /** Where the person is, such as the section's name. Shown in the phone bar only, in place of `title`. */
  phoneTitle?: ReactNode;
  search?: ReactNode;
  actions?: ReactNode;
  /** Account area, such as `ShellAccount`. */
  account?: ReactNode;
  /** Where `account` sits beside the rail or sidebar: the topbar (default) or the sidebar's foot (v14). Phones keep it in the bar. */
  accountPlacement?: 'topbar' | 'rail';
  /** The person and their way out, at the foot of the phone drawer; beside its close button on a short screen. */
  drawerAccount?: ReactNode;
  /** Defaults to `auto`: phone below 760px or on a screen under 500px tall, rail below 1400px, full from 1400px. */
  navMode?: ShellNavMode;
  /** Id of `main`, the skip link's target. Defaults to `maker-main`. */
  mainId?: string;
  /**
   * `wash`: soft teal and gold light on cream, as in the final admin flow. Else the URL of the
   * Maker ground image (the DS `assets/pattern-walkthrough.jpg`, served by the app).
   * Paints the DS `.cs-ground-pattern` behind the page; without it the page is plain cream.
   */
  ground?: 'wash' | (string & {});
  /** Height the sidebar fills; defaults to `100dvh`. Set it when the shell sits in a frame. */
  height?: CSSProperties['height'];
  /** Translated strings; missing keys use the English defaults. */
  labels?: Partial<AppShellLabels>;
  children: ReactNode;
  ref?: Ref<HTMLDivElement>;
}
