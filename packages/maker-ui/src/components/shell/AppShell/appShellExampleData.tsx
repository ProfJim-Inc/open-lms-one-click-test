import type { JSX, MouseEvent } from 'react';
import type { ShellNavGroup, ShellNavItem } from './AppShell.types';
import { ShellLockup } from './ShellLockup';
import {
  BookIcon,
  CardIcon,
  ChatIcon,
  GearIcon,
  HomeIcon,
  KeyIcon,
  PaletteIcon,
  ShieldIcon,
  SlidersIcon,
  UsersIcon,
} from '../../../icons';
import type { MakerIconComponent } from '../../../icons';

// Examples stay on the page: links keep their href but never navigate.
const stay = (event: MouseEvent<HTMLElement>): void => event.preventDefault();

function item(key: string, label: string, Icon: MakerIconComponent, extra?: Partial<ShellNavItem>) {
  const glyph = <Icon size={18} />;
  return { key, label, href: `#${key}`, icon: glyph, onClick: stay, ...extra };
}

export const EXAMPLE_NAV: readonly ShellNavGroup[] = [
  {
    key: 'main',
    label: 'Workspace',
    items: [
      item('overview', 'Overview', HomeIcon),
      item('learning', 'Learning', BookIcon),
      item('sessions', 'Sessions', ChatIcon, { count: 6, countLabel: '6 to review' }),
      item('people', 'People', UsersIcon),
    ],
  },
  {
    key: 'admin',
    label: 'Admin',
    items: [
      item('billing', 'Billing', CardIcon, { count: 3 }),
      item('settings', 'Settings', SlidersIcon),
    ],
  },
];

// The same nav with Settings as a section: a flyout in the rail, a list in the sidebar.
export const EXAMPLE_SECTION_NAV: readonly ShellNavGroup[] = [
  EXAMPLE_NAV[0] as ShellNavGroup,
  {
    key: 'admin',
    label: 'Admin',
    items: [
      item('billing', 'Billing', CardIcon, { count: 3 }),
      {
        key: 'settings',
        label: 'Settings',
        icon: <GearIcon size={18} />,
        items: [
          item('themes', 'Themes', PaletteIcon, { description: 'Looks and web addresses' }),
          item('access', 'Admins and access', KeyIcon, { description: 'Who can sign in here' }),
          item('safety', 'Safety alerts', ShieldIcon, { description: 'Signals and emails' }),
        ],
      },
    ],
  },
];

export function ExampleLockup(): JSX.Element {
  return (
    <ShellLockup
      href="#overview"
      label="Admin, go to overview"
      word="Admin"
      mark={<HomeIcon size={20} />}
      onClick={stay}
    />
  );
}
