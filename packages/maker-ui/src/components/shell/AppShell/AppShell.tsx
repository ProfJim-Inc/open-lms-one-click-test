import { useId } from 'react';
import type { CSSProperties, JSX, MouseEvent, ReactNode } from 'react';
import { ShellMain, ShellRoot, SkipLinkRoot } from './AppShell.styles';
import type { AppShellLabels, AppShellProps, ShellLayout } from './AppShell.types';
import { NavDrawer } from './NavDrawer';
import { ShellLayoutContext } from './ShellLayoutContext';
import { SideNav } from './SideNav';
import type { SideNavProps } from './SideNav';
import { Sidebar } from './Sidebar';
import { hasTopbar, PhoneToolsRow, Topbar } from './Topbar';
import type { TopbarSlots } from './Topbar';
import { useDrawer } from './useDrawer';
import type { Drawer } from './useDrawer';
import { useViewportLayout } from './useViewportLayout';
import { placeAccount } from './shellModel';
import { splitShellProps } from './splitShellProps';

export const defaultAppShellLabels: AppShellLabels = {
  nav: 'Primary',
  skip: 'Skip to content',
  openMenu: 'Open menu',
  closeMenu: 'Close menu',
  menu: 'Menu',
};

function SkipLink({ mainId, label }: { mainId: string; label: string }): JSX.Element {
  const onClick = (event: MouseEvent<HTMLAnchorElement>): void => {
    event.preventDefault();
    document.getElementById(mainId)?.focus();
  };
  return (
    <SkipLinkRoot href={`#${mainId}`} onClick={onClick}>
      {label}
    </SkipLinkRoot>
  );
}

interface ChromeProps {
  layout: ShellLayout;
  slots: TopbarSlots;
  /** The account at the sidebar's foot (`accountPlacement="rail"`). */
  foot: ReactNode;
  nav: Omit<SideNavProps, 'layout'>;
  labels: AppShellLabels;
  drawer: Drawer;
  drawerAccount: ReactNode;
}

function PhoneChrome(props: Omit<ChromeProps, 'layout'>): JSX.Element {
  const { slots, nav, labels, drawer, drawerAccount } = props;
  const drawerId = `${useId()}-drawer`;
  const menu = {
    label: labels.openMenu,
    expanded: drawer.open,
    controls: drawerId,
    onOpen: drawer.show,
    buttonRef: drawer.triggerRef,
  };
  return (
    <>
      <Topbar layout="phone" slots={slots} menu={menu} />
      <PhoneToolsRow {...slots} />
      <NavDrawer
        id={drawerId}
        open={drawer.open}
        labels={labels}
        brand={slots.brand}
        account={drawerAccount}
        panelRef={drawer.panelRef}
        onClose={drawer.close}
      >
        <SideNav {...nav} layout="full" onNavigate={drawer.close} />
      </NavDrawer>
    </>
  );
}

/** Phone: teal bar, tools row and drawer. Wider: the topbar when it has slots, and the sidebar. */
function ShellChrome(props: ChromeProps): JSX.Element {
  const { layout, slots, nav, foot } = props;
  if (layout === 'phone') {
    return <PhoneChrome {...props} />;
  }
  return (
    <>
      {hasTopbar(slots) ? <Topbar layout={layout} slots={slots} menu={null} /> : null}
      <Sidebar layout={layout} brand={slots.brand} foot={foot} activeKey={nav.activeKey}>
        <SideNav {...nav} layout={layout} />
      </Sidebar>
    </>
  );
}

/** The root style: the caller's, plus the shell height and the ground image as CSS variables. */
function rootStyle({ style, height, ground }: Pick<AppShellProps, 'style' | 'height' | 'ground'>) {
  const vars: Record<string, string> = {};
  if (height !== undefined) {
    vars['--maker-shell-height'] = typeof height === 'number' ? `${height}px` : height;
  }
  if (ground && ground !== 'wash') {
    vars['--maker-ground-image'] = `url("${ground}")`;
  }
  return { ...style, ...vars } as CSSProperties;
}

const groundOf = (ground: string | undefined): 'wash' | 'pattern' | undefined => {
  if (!ground) {
    return undefined;
  }
  return ground === 'wash' ? 'wash' : 'pattern';
};

/** Maker app frame: skip link, teal sidebar (full, rail or phone drawer), topbar and main. */
export function AppShell(props: AppShellProps): JSX.Element {
  const { slots, nav, options, root, drawerAccount } = splitShellProps(props);
  const labels = { ...defaultAppShellLabels, ...options.labels };
  const layout = useViewportLayout(options.navMode);
  const drawer = useDrawer(layout);
  const placed = placeAccount(slots, options.accountPlacement, layout);
  return (
    <ShellLayoutContext.Provider value={layout}>
      <ShellRoot
        {...root}
        style={rootStyle(options)}
        data-layout={layout}
        data-ground={groundOf(options.ground)}
        data-topbar={layout !== 'phone' && hasTopbar(placed.topbar)}
      >
        <SkipLink mainId={options.mainId} label={labels.skip} />
        <ShellChrome
          layout={layout}
          slots={placed.topbar}
          foot={placed.foot}
          nav={{ ...nav, label: labels.nav, closeLabel: labels.closeMenu }}
          labels={labels}
          drawer={drawer}
          drawerAccount={drawerAccount}
        />
        <ShellMain id={options.mainId} tabIndex={-1}>
          {options.children}
        </ShellMain>
      </ShellRoot>
    </ShellLayoutContext.Provider>
  );
}
