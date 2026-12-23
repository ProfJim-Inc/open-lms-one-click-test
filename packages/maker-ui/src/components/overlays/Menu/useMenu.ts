import { useId, useRef, useState } from 'react';
import type { KeyboardEvent, RefObject } from 'react';
import { moveRoving, useEscapeKey, useLayer, useOutsideClick } from '../../internal';
import type { MenuEntry } from './Menu.types';
import { isItem, menuMove, rovingItems, typeaheadMatch } from './menuModel';
import { isTypeaheadKey, useTypeahead } from '../../internal';

export interface MenuState {
  open: boolean;
  active: number;
  /** Opened or moved by keys: the focused row shows the highlight (a click shows hover only). */
  keyboard: boolean;
  menuId: string;
  triggerId: string;
  trigger: RefObject<HTMLButtonElement | null>;
  paper: RefObject<HTMLDivElement | null>;
  show: (at: 'first' | 'last', byKeyboard: boolean) => void;
  close: (refocus: boolean) => void;
  select: (index: number) => void;
  onItemKeyDown: (index: number, event: KeyboardEvent<HTMLElement>) => void;
}

function useOpenState(items: readonly MenuEntry[], onOpenChange?: (open: boolean) => void) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [keyboard, setKeyboard] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const change = (next: boolean): void => {
    setOpen(next);
    onOpenChange?.(next);
  };
  const show = (at: 'first' | 'last', byKeyboard: boolean): void => {
    setKeyboard(byKeyboard);
    setActive(moveRoving(rovingItems(items), -1, at));
    change(true);
  };
  const close = (refocus: boolean): void => {
    change(false);
    if (refocus) {
      trigger.current?.focus();
    }
  };
  return { open, active, setActive, keyboard, setKeyboard, trigger, show, close };
}

interface ItemKeyDeps {
  setActive: (update: (current: number) => number) => void;
  setKeyboard: (keyboard: boolean) => void;
  close: (refocus: boolean) => void;
}

function useItemKeys(items: readonly MenuEntry[], deps: ItemKeyDeps): MenuState['onItemKeyDown'] {
  const { setActive, setKeyboard, close } = deps;
  const typeahead = useTypeahead();
  return (index, event) => {
    const move = menuMove(event.key);
    if (move) {
      event.preventDefault();
      setKeyboard(true);
      setActive(() => moveRoving(rovingItems(items), index, move));
    } else if (event.key === 'Tab') {
      close(true);
    } else if (isTypeaheadKey(event)) {
      const match = typeaheadMatch(items, typeahead.push(event.key), index);
      setKeyboard(true);
      setActive((current) => (match >= 0 ? match : current));
    }
  };
}

/** Open state, roving focus, typeahead and dismissal for a menu button. */
export function useMenu(
  items: readonly MenuEntry[],
  onOpenChange?: (open: boolean) => void,
): MenuState {
  const base = useId();
  const state = useOpenState(items, onOpenChange);
  const { open, setActive, close } = state;
  const paper = useRef<HTMLDivElement>(null);
  const isTop = useLayer(open);
  const onEscape = (event: globalThis.KeyboardEvent): void => {
    event.preventDefault();
    close(true);
  };
  useEscapeKey({ active: open, when: isTop, onEscape });
  useOutsideClick({ active: open, inside: [paper, state.trigger], onOutside: () => close(false) });
  const select = (index: number): void => {
    const entry = items[index];
    if (entry && isItem(entry) && !entry.disabled) {
      close(true);
      entry.onSelect?.();
    }
  };
  const onItemKeyDown = useItemKeys(items, { setActive, setKeyboard: state.setKeyboard, close });
  return {
    ...state,
    paper,
    menuId: `${base}-menu`,
    triggerId: `${base}-trigger`,
    select,
    onItemKeyDown,
  };
}
