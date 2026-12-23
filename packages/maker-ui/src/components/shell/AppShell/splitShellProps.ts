import type { ElementType, HTMLAttributes } from 'react';
import type { AppShellProps, ShellNavGroup, ShellNavMode } from './AppShell.types';
import type { TopbarSlots } from './Topbar';

export interface ShellProps {
  slots: TopbarSlots;
  nav: { groups: readonly ShellNavGroup[]; activeKey?: string; linkComponent: ElementType };
  drawerAccount: AppShellProps['drawerAccount'];
  options: Pick<AppShellProps, 'height' | 'ground' | 'labels' | 'children' | 'style'> & {
    navMode: ShellNavMode;
    accountPlacement: 'topbar' | 'rail';
    mainId: string;
  };
  root: HTMLAttributes<HTMLDivElement> & Pick<AppShellProps, 'ref'>;
}

/** Sorts AppShell props into topbar slots, nav, shell options and root `div` attributes. */
export function splitShellProps(props: AppShellProps): ShellProps {
  const { brand, title, phoneTitle, search, actions, account, nav, ...others } = props;
  const { activeKey, linkComponent, drawerAccount, ...rest } = others;
  const { navMode, accountPlacement, mainId, height, ground, labels, children, style, ...root } =
    rest;
  return {
    slots: { brand, title, phoneTitle, search, actions, account },
    drawerAccount,
    nav: { groups: nav, activeKey, linkComponent: linkComponent ?? 'a' },
    options: {
      navMode: navMode ?? 'auto',
      accountPlacement: accountPlacement ?? 'topbar',
      mainId: mainId ?? 'maker-main',
      height,
      ground,
      labels,
      children,
      style,
    },
    root,
  };
}
