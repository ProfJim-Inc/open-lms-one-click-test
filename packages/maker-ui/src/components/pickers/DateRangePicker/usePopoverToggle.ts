import { useEffect, useRef, useState } from 'react';
import type { PopoverCloseReason } from './PickerPopover';

export interface PopoverToggle {
  open: boolean;
  /** The trigger, kept in state so the popover re-anchors once it mounts. */
  anchor: HTMLButtonElement | null;
  setAnchor: (node: HTMLButtonElement | null) => void;
  toggle: () => void;
  /** Closes; `restore` hands focus back to the trigger. */
  close: (restore: boolean) => void;
  /** Escape restores focus; an outside click leaves it where the user clicked. */
  dismiss: (reason: PopoverCloseReason) => void;
}

/** Open state of a trigger-anchored popover. */
export function usePopoverToggle(): PopoverToggle {
  const [open, setOpen] = useState(false);
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  const restore = useRef(false);
  // Focus moves back once the focus trap has unmounted, or the trap would pull it back in.
  useEffect(() => {
    if (!open && restore.current) {
      restore.current = false;
      anchor?.focus();
    }
  }, [open, anchor]);
  const close = (back: boolean): void => {
    restore.current = back;
    setOpen(false);
  };
  return {
    open,
    anchor,
    setAnchor,
    toggle: () => setOpen((was) => !was),
    close,
    dismiss: (reason) => close(reason === 'escape'),
  };
}
