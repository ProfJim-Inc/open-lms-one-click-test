import { useRef, useState } from 'react';
import type { RefObject } from 'react';
import { useControllableState, useFieldId } from '../../internal';
import { triggerSpace, viewportRoom } from './popoverFit';
import type { TriggerSpace } from './popoverFit';

export interface SelectCoreOptions {
  id?: string;
  value?: string | null;
  defaultValue?: string | null;
  onOpenChange?: (open: boolean) => void;
}

export interface SelectIds {
  trigger: string;
  label: string;
  list: string;
}

export interface SelectCore {
  ids: SelectIds;
  selected: string | null;
  setSelected: (value: string | null) => void;
  open: boolean;
  /** Index of the highlighted option; -1 for none. */
  active: number;
  setActive: (index: number) => void;
  trigger: RefObject<HTMLButtonElement | null>;
  /** Trigger width when the popover opened, for sizing the paper. */
  anchorWidth: number;
  /** Room above and below the trigger when the popover opened. */
  space: TriggerSpace;
  show: (active: number) => void;
  /** Closes; `refocus` returns focus to the trigger. */
  hide: (refocus: boolean) => void;
}

const UNMEASURED = { width: 0, space: { above: Infinity, below: Infinity } };

function measure(trigger: HTMLElement | null): { width: number; space: TriggerSpace } {
  if (!trigger) {
    return UNMEASURED;
  }
  const rect = trigger.getBoundingClientRect();
  const whole = viewportRoom(window.innerHeight);
  return { width: rect.width, space: { ...triggerSpace(rect, window.innerHeight), whole } };
}

type OpenState = Pick<
  SelectCore,
  'open' | 'active' | 'setActive' | 'trigger' | 'anchorWidth' | 'space' | 'show' | 'hide'
>;

// Open, highlight and the trigger measured at open time.
function useOpenState(onOpenChange?: (open: boolean) => void): OpenState {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [anchor, setAnchor] = useState(UNMEASURED);
  const trigger = useRef<HTMLButtonElement>(null);
  const show = (index: number): void => {
    setAnchor(measure(trigger.current));
    setActive(index);
    setOpen(true);
    onOpenChange?.(true);
  };
  const hide = (refocus: boolean): void => {
    if (open) {
      setOpen(false);
      setActive(-1);
      onOpenChange?.(false);
    }
    if (refocus) {
      trigger.current?.focus();
    }
  };
  return {
    open,
    active,
    setActive,
    trigger,
    anchorWidth: anchor.width,
    space: anchor.space,
    show,
    hide,
  };
}

/** Value, open state, highlight and ids every Maker select shares. */
export function useSelectCore(options: SelectCoreOptions): SelectCore {
  const base = useFieldId(options.id);
  const [selected, setSelected] = useControllableState<string | null>({
    value: options.value,
    defaultValue: options.defaultValue ?? null,
  });
  const state = useOpenState(options.onOpenChange);
  const ids = { trigger: base, label: `${base}-label`, list: `${base}-listbox` };
  return { ids, selected, setSelected, ...state };
}
