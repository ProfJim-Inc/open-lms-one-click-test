import type { JSX, ReactNode, RefObject } from 'react';
import { useMotionReduced } from '../../../motion/shared/MotionPreference';
import { DrawerAccount, DrawerHead, DrawerNav, DrawerPanel, DrawerScrim } from './NavDrawer.styles';
import { TileButton } from './Sidebar.styles';
import { CloseIcon } from '../../../icons';

export interface NavDrawerProps {
  id: string;
  open: boolean;
  labels: { menu: string; closeMenu: string };
  brand?: ReactNode;
  account?: ReactNode;
  panelRef: RefObject<HTMLDivElement | null>;
  onClose: () => void;
  children: ReactNode;
}

/** Phone nav: a modal panel from the left over a scrim; renders nothing while closed. */
export function NavDrawer(props: NavDrawerProps): JSX.Element | null {
  const { id, open, labels, brand, account, panelRef, onClose, children } = props;
  const reduced = useMotionReduced();
  if (!open) {
    return null;
  }
  return (
    <>
      <DrawerScrim aria-hidden="true" data-drawer-scrim="" onClick={onClose} />
      <DrawerPanel
        ref={panelRef}
        id={id}
        role="dialog"
        aria-modal="true"
        aria-label={labels.menu}
        data-drawer=""
        data-motion={reduced ? 'off' : 'on'}
      >
        <DrawerHead>
          {brand ?? <span />}
          <TileButton type="button" aria-label={labels.closeMenu} onClick={onClose}>
            <CloseIcon size={18} />
          </TileButton>
        </DrawerHead>
        <DrawerNav>{children}</DrawerNav>
        {account ? <DrawerAccount data-on-rail="">{account}</DrawerAccount> : null}
      </DrawerPanel>
    </>
  );
}
