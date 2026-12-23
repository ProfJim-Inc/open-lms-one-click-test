import type { ElementType, JSX, MouseEvent } from 'react';
import type { ShellNavItem } from './AppShell.types';
import { HiddenText, LinkBadge, LinkDot, LinkLabel, LinkRoot, LinkTile } from './NavLink.styles';
import { badgeText } from './shellModel';

export interface NavLinkProps {
  item: ShellNavItem;
  active: boolean;
  linkComponent: ElementType;
  /** Runs after the item's own `onClick`, such as closing the phone drawer. */
  onNavigate?: () => void;
}

function Badge({ count, countLabel }: Pick<ShellNavItem, 'count' | 'countLabel'>) {
  if (count === undefined) {
    return null;
  }
  return (
    <>
      {' '}
      <LinkBadge aria-hidden={countLabel ? true : undefined}>{badgeText(count)}</LinkBadge>
      {countLabel ? <HiddenText>{`, ${countLabel}`}</HiddenText> : null}
    </>
  );
}

function Dot({ dot }: Pick<ShellNavItem, 'dot'>) {
  return dot ? (
    <>
      <LinkDot aria-hidden="true" data-nav-dot="" />
      <HiddenText>{`, ${dot}`}</HiddenText>
    </>
  ) : null;
}

/** One sidebar destination: tile, label, optional count badge. */
export function NavLink({ item, active, linkComponent, onNavigate }: NavLinkProps): JSX.Element {
  const { label, href, icon, count, countLabel, dot, onClick } = item;
  const handleClick = (event: MouseEvent<HTMLElement>): void => {
    onClick?.(event);
    onNavigate?.();
  };
  return (
    <LinkRoot
      as={linkComponent}
      href={href}
      aria-current={active ? 'page' : undefined}
      onClick={handleClick}
    >
      <LinkTile aria-hidden="true">{icon}</LinkTile>
      <LinkLabel>{label}</LinkLabel>
      <Badge count={count} countLabel={countLabel} />
      <Dot dot={dot} />
    </LinkRoot>
  );
}
