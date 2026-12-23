import type { KeyboardEvent } from 'react';
import { handleListKey, isComposing, isPrintable } from '../shared/listKeys';
import {
  listMove,
  moveActive,
  openIndex,
  typeaheadIndex,
  typeaheadQuery,
} from '../shared/listModel';
import type { SelectOption } from '../shared/option.types';
import type { SelectCore } from '../shared/useSelectCore';
import { useTypeahead } from '../../internal';
import type { Typeahead } from '../../internal';

const OPENERS = new Set(['ArrowDown', 'ArrowUp', 'Enter', ' ']);

interface KeyContext {
  core: SelectCore;
  options: readonly SelectOption[];
  choose: (index: number) => void;
  typeahead: Typeahead;
}

function seek({ options, typeahead }: KeyContext, char: string, from: number): number {
  return typeaheadIndex(options, typeaheadQuery(typeahead.push(char)), from);
}

// Closed: arrows, Enter and Space open on the selection; Home and End open at the ends; letters seek.
function onClosed(ctx: KeyContext, event: KeyboardEvent<HTMLButtonElement>): void {
  const { core, options } = ctx;
  const start = openIndex(options, core.selected);
  const move = listMove(event.key);
  if (OPENERS.has(event.key) || move) {
    event.preventDefault();
    const jump = move === 'first' || move === 'last';
    core.show(jump ? moveActive(options, -1, move) : start);
  } else if (isPrintable(event)) {
    // Search after the selection, or from the very first option when nothing is selected.
    const selected = options.findIndex((o) => o.value === core.selected && !o.disabled);
    const found = seek(ctx, event.key, selected);
    core.show(found >= 0 ? found : start);
  }
}

// Open: Space chooses unless it extends a typeahead query; Tab closes; letters seek.
function onOpen(ctx: KeyContext, event: KeyboardEvent<HTMLButtonElement>): void {
  const { core, options, choose, typeahead } = ctx;
  if (event.key === ' ' && !typeahead.typing()) {
    event.preventDefault();
    choose(core.active);
    return;
  }
  const list = {
    options,
    active: core.active,
    setActive: core.setActive,
    choose,
    close: core.hide,
  };
  if (handleListKey(event, list)) {
    return;
  }
  if (event.key === 'Tab') {
    core.hide(false);
  } else if (isPrintable(event)) {
    // Keeps Space from also clicking the trigger while it extends a query.
    event.preventDefault();
    const found = seek(ctx, event.key, core.active);
    core.setActive(found >= 0 ? found : core.active);
  }
}

/** Select-only combobox keys; focus never leaves the trigger. */
export function useSelectKeys(
  core: SelectCore,
  options: readonly SelectOption[],
  choose: (index: number) => void,
): (event: KeyboardEvent<HTMLButtonElement>) => void {
  const ctx = { core, options, choose, typeahead: useTypeahead() };
  return (event) => {
    if (isComposing(event)) {
      return;
    }
    if (core.open) {
      onOpen(ctx, event);
    } else {
      onClosed(ctx, event);
    }
  };
}
