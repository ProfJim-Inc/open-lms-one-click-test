import type { JSX } from 'react';
import { Menu } from '../../overlays/Menu';
import type { MenuEntry } from '../../overlays/Menu';
import { ShellAccount } from '../ShellAccount/ShellAccount';
import { ShellAccountButton } from '../ShellAccount/ShellAccountButton';
import { ArrowRightIcon, SlidersIcon, UsersIcon } from '../../../icons';

export const ACCOUNT_ITEMS: readonly MenuEntry[] = [
  { id: 'profile', label: 'Profile', icon: <UsersIcon /> },
  { id: 'settings', label: 'Settings', icon: <SlidersIcon /> },
  { kind: 'divider', id: 'd1' },
  { id: 'sign-out', label: 'Sign out', danger: true, icon: <ArrowRightIcon /> },
];

/** The account slot as a Menu trigger: avatar, name and role open Profile, Settings, Sign out. */
export function AccountMenu({ items = ACCOUNT_ITEMS }: { items?: readonly MenuEntry[] }) {
  return (
    <Menu
      label="Account"
      items={items}
      header={{ title: 'Sam Adeyemi', caption: 'Admin · Riverside Learning' }}
      renderTrigger={(props): JSX.Element => (
        <ShellAccountButton type="button" {...props}>
          <ShellAccount name="Sam Adeyemi" role="Admin" />
        </ShellAccountButton>
      )}
    />
  );
}
