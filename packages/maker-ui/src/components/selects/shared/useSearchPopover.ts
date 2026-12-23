import { useState } from 'react';
import type { FocusEvent, KeyboardEvent } from 'react';
import type { SelectCore } from './useSelectCore';

export interface SearchPopover {
  query: string;
  setQuery: (query: string) => void;
  /** Opens with an empty query, highlighting `active`. */
  openAt: (active: number) => void;
  onTriggerKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void;
  /** Closes when focus leaves the panel; back to the trigger if focus went nowhere. */
  onPanelBlur: (event: FocusEvent<HTMLDivElement>) => void;
}

/** Open, query and focus rules for a select whose popover holds a search field. */
export function useSearchPopover(
  core: SelectCore,
  startIndex: () => number,
  onOpen?: () => void,
): SearchPopover {
  const [query, setQuery] = useState('');
  const openAt = (active: number): void => {
    setQuery('');
    onOpen?.();
    core.show(active);
  };
  const onTriggerKeyDown = (event: KeyboardEvent<HTMLButtonElement>): void => {
    if (!core.open && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
      event.preventDefault();
      openAt(startIndex());
    }
  };
  const onPanelBlur = (event: FocusEvent<HTMLDivElement>): void => {
    const next = event.relatedTarget as Node | null;
    if (event.currentTarget.contains(next) || next === core.trigger.current) {
      return;
    }
    core.hide(next === null);
  };
  return { query, setQuery, openAt, onTriggerKeyDown, onPanelBlur };
}
