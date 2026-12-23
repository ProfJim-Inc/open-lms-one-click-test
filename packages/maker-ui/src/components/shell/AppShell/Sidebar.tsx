import type { JSX, ReactNode } from 'react';
import type { ShellLayout } from './AppShell.types';
import {
  BrandSeparator,
  BrandSlot,
  FootSeparator,
  FootSlot,
  SidebarCell,
  SidebarPanel,
} from './Sidebar.styles';
import { SidebarScroll } from './SidebarScroll';

export interface SidebarProps {
  layout: Exclude<ShellLayout, 'phone'>;
  brand?: ReactNode;
  /** Below the nav, after a rule: the account in v14's rail. */
  foot?: ReactNode;
  /** The current page's item, kept on screen when the nav scrolls. */
  activeKey?: string;
  children: ReactNode;
}

/** The teal sidebar panel: brand lockup on top, scrolling nav, then an optional foot (the account). */
export function Sidebar(props: SidebarProps): JSX.Element {
  const { layout, brand, foot, activeKey, children } = props;
  return (
    <SidebarCell>
      <SidebarPanel data-layout={layout}>
        {brand ? (
          <>
            <BrandSlot>{brand}</BrandSlot>
            <BrandSeparator aria-hidden="true" />
          </>
        ) : null}
        <SidebarScroll activeKey={activeKey}>{children}</SidebarScroll>
        {foot ? (
          <>
            <FootSeparator aria-hidden="true" />
            <FootSlot data-on-rail="">{foot}</FootSlot>
          </>
        ) : null}
      </SidebarPanel>
    </SidebarCell>
  );
}
