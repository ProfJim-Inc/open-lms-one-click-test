import type { JSX, ReactNode, RefObject } from 'react';
import type { ShellLayout } from './AppShell.types';
import { TileButton } from './Sidebar.styles';
import { PhoneTools, SearchSlot, TitleSlot, ToolSlot, TopbarRoot } from './Topbar.styles';
import { MenuIcon } from '../../../icons';

export interface TopbarSlots {
  brand?: ReactNode;
  title?: ReactNode;
  /** In place of `title` in the phone bar. */
  phoneTitle?: ReactNode;
  search?: ReactNode;
  actions?: ReactNode;
  account?: ReactNode;
}

export interface MenuButtonProps {
  label: string;
  expanded: boolean;
  controls: string;
  onOpen: () => void;
  buttonRef: RefObject<HTMLButtonElement | null>;
}

interface TopbarProps {
  layout: ShellLayout;
  slots: TopbarSlots;
  /** The drawer's menu button; phone only. */
  menu: MenuButtonProps | null;
}

/** True when the desktop topbar has something to show. */
export function hasTopbar({ title, search, actions, account }: TopbarSlots): boolean {
  return Boolean(title || search || actions || account);
}

function MenuButton({ label, expanded, controls, onOpen, buttonRef }: MenuButtonProps) {
  return (
    <TileButton
      ref={buttonRef}
      type="button"
      aria-label={label}
      aria-expanded={expanded}
      aria-controls={expanded ? controls : undefined}
      onClick={onOpen}
    >
      <MenuIcon size={18} />
    </TileButton>
  );
}

/** Phone: the teal bar with menu, brand, title and account. */
function PhoneBar({ slots, menu }: Omit<TopbarProps, 'layout'>): JSX.Element {
  const { brand, title, phoneTitle, account } = slots;
  return (
    <TopbarRoot data-layout="phone">
      {menu ? <MenuButton {...menu} /> : null}
      {brand ? <ToolSlot>{brand}</ToolSlot> : null}
      <TitleSlot>{phoneTitle ?? title}</TitleSlot>
      {account ? <ToolSlot>{account}</ToolSlot> : null}
    </TopbarRoot>
  );
}

/** Desktop and laptop: title, search, actions and account above main. */
function DesktopBar({ layout, slots }: Omit<TopbarProps, 'menu'>): JSX.Element {
  const { title, search, actions, account } = slots;
  return (
    <TopbarRoot data-layout={layout}>
      <TitleSlot>{title}</TitleSlot>
      {search ? <SearchSlot>{search}</SearchSlot> : null}
      {actions ? <ToolSlot>{actions}</ToolSlot> : null}
      {account ? <ToolSlot>{account}</ToolSlot> : null}
    </TopbarRoot>
  );
}

/** The `banner` landmark; its shape follows the layout. */
export function Topbar({ layout, slots, menu }: TopbarProps): JSX.Element {
  return layout === 'phone' ? (
    <PhoneBar slots={slots} menu={menu} />
  ) : (
    <DesktopBar layout={layout} slots={slots} />
  );
}

/** Phone row under the teal bar for the search and actions slots. */
export function PhoneToolsRow({ search, actions }: TopbarSlots): JSX.Element | null {
  if (!search && !actions) {
    return null;
  }
  return (
    <PhoneTools>
      {search ? <div>{search}</div> : null}
      {actions ? <ToolSlot>{actions}</ToolSlot> : null}
    </PhoneTools>
  );
}
