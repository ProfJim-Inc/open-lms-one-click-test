'use client';

import {
  AppShell,
  ShellLockup,
  useShellLayout,
  type ShellNavGroup,
  type ShellNavMode,
} from '@open-lms/maker-ui';
import type { StaticImageData } from 'next/image';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState, type JSX, type MouseEvent, type ReactNode } from 'react';
import { ADMIN_HOME } from '../_menu/menu';
import { AccountMenu } from './AccountMenu';
import { AdminIcon } from './AdminIcon';
import { ADMIN_BAR_NAME } from './brand';
import { DrawerAccount } from './DrawerAccount';
import logoMark from './logo-mark.svg';
import { ShellLink } from './parts';
import { ShellMenuProvider } from './shell-menu';
import {
  activeKeyFor,
  LAYOUT_COOKIE,
  MAIN_ID,
  rememberChoice,
  type ShellData,
  type ShellGroup,
} from './shell-model';
import makerGround from './maker-ground.webp';

/** A logo of any shape, inside the mark's tile. */
const OWN_LOGO = { width: 32, height: 32, objectFit: 'contain' } as const;
const MENU_LABELS = { openMenu: 'Open menu', closeMenu: 'Close menu' };

// One group needs no heading: it would only repeat the menu's own name.
const toNavGroup = (group: ShellGroup, _index: number, all: readonly unknown[]): ShellNavGroup => ({
  key: group.key,
  label: all.length > 1 ? group.label : undefined,
  items: group.entries.map((entry) => ({
    key: entry.key,
    label: entry.label,
    href: entry.path,
    icon: <AdminIcon name={entry.icon} size={18} />,
  })),
});

/** After a page change, starts keyboard and screen-reader users at the new page's content. */
function useFocusMainOnNavigate(pathname: string): void {
  const previous = useRef(pathname);
  useEffect(() => {
    if (previous.current !== pathname) {
      previous.current = pathname;
      document.getElementById(MAIN_ID)?.focus();
    }
  }, [pathname]);
}

function ShellEffects({ pathname }: { pathname: string }): null {
  const layout = useShellLayout();
  useFocusMainOnNavigate(pathname);
  useEffect(() => rememberChoice(LAYOUT_COOKIE, layout), [layout]);
  return null;
}

/**
 * The server cannot measure the browser, so the first paint uses the layout it was told
 * (remembered from the last visit); once mounted the shell follows the real width.
 */
function useNavMode(initial: ShellNavMode): ShellNavMode {
  const [mode, setMode] = useState<ShellNavMode>(initial);
  useEffect(() => setMode('compact'), []);
  return mode;
}

// The design system closes its phone drawer for menu links only; the logo sits in it too.
function closeDrawerAround(event: MouseEvent<HTMLElement>): void {
  event.currentTarget
    .closest('[role="dialog"]')
    ?.querySelector<HTMLButtonElement>(`button[aria-label="${MENU_LABELS.closeMenu}"]`)
    ?.click();
}

function Lockup({ logo }: Pick<AdminShellProps, 'logo'>): JSX.Element {
  return (
    <ShellLockup
      href={ADMIN_HOME}
      label="Admin home"
      word=""
      mark={
        logo === null ? (
          <img src={(logoMark as StaticImageData).src} alt="" />
        ) : (
          <img src={logo} alt="" style={OWN_LOGO} />
        )
      }
      linkComponent={ShellLink}
      onClick={closeDrawerAround}
    />
  );
}

export interface AdminShellProps {
  data: ShellData;
  /** The organisation's own logo; null shows the standard mark. */
  logo?: string | null;
  children: ReactNode;
}

/** The admin frame: the rail, the signed-in person at its foot, and the page. */
export function AdminShell({ data, logo = null, children }: AdminShellProps): JSX.Element {
  const pathname = usePathname();
  const navMode = useNavMode(data.initialLayout);
  const { person, signOutPath } = data;
  const entries = data.groups.flatMap((group) => [...group.entries]);
  const activeKey = activeKeyFor(pathname, entries);
  const section = entries.find((entry) => entry.key === activeKey)?.label;
  return (
    <AppShell
      nav={data.groups.map(toNavGroup)}
      activeKey={activeKey}
      linkComponent={ShellLink}
      brand={<Lockup logo={logo} />}
      phoneTitle={section ?? ADMIN_BAR_NAME}
      account={<AccountMenu person={person} signOutPath={signOutPath} />}
      accountPlacement="rail"
      drawerAccount={<DrawerAccount person={person} signOutPath={signOutPath} />}
      navMode={navMode}
      mainId={MAIN_ID}
      ground={makerGround.src}
      labels={{ nav: 'Admin', ...MENU_LABELS }}
    >
      <ShellEffects pathname={pathname} />
      <ShellMenuProvider groups={data.groups}>{children}</ShellMenuProvider>
    </AppShell>
  );
}
