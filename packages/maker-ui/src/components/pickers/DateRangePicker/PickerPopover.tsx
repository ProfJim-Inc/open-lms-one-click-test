import Popper from '@mui/material/Popper';
import FocusTrap from '@mui/material/Unstable_TrapFocus';
import { useRef } from 'react';
import type { JSX, KeyboardEvent, ReactNode } from 'react';
import { useMotionReduced } from '../../../motion/shared/MotionPreference';
import { PopoverPanel } from './PickerPopover.styles';
import { useOutsidePress } from './useOutsidePress';

export type PopoverCloseReason = 'escape' | 'outside';

export interface PickerPopoverProps {
  open: boolean;
  anchor: HTMLElement | null;
  /** Name of the dialog. */
  label: string;
  onClose: (reason: PopoverCloseReason) => void;
  children: ReactNode;
}

const MODIFIERS = [
  { name: 'offset', options: { offset: [0, 6] } },
  { name: 'flip', options: { padding: 8, fallbackPlacements: ['top-start', 'bottom-end'] } },
  { name: 'preventOverflow', options: { padding: 8, altAxis: true } },
];

/** Anchored dialog: flips when cramped, traps Tab, closes on Escape and outside press. */
export function PickerPopover(props: PickerPopoverProps): JSX.Element {
  const { open, anchor, label, onClose, children } = props;
  const still = useMotionReduced();
  const panel = useRef<HTMLDivElement>(null);
  useOutsidePress({ panel, anchor, onOutside: () => onClose('outside'), active: open });
  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      onClose('escape');
    }
  };
  return (
    <Popper
      role="presentation"
      open={open}
      anchorEl={anchor}
      placement="bottom-start"
      modifiers={MODIFIERS}
      sx={{ zIndex: (theme) => theme.zIndex.modal }}
    >
      <FocusTrap open disableAutoFocus disableRestoreFocus>
        <PopoverPanel
          ref={panel}
          role="dialog"
          aria-modal="true"
          aria-label={label}
          tabIndex={-1}
          data-still={still || undefined}
          onKeyDown={onKeyDown}
        >
          {children}
        </PopoverPanel>
      </FocusTrap>
    </Popper>
  );
}
