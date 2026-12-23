import { useRef } from 'react';
import type { KeyboardEvent, RefObject } from 'react';
import type { SegmentedTab } from './SegmentedTabs.types';
import { moveTab, tabMove } from './tabsModel';

export interface TabKeys {
  refs: RefObject<(HTMLElement | null)[]>;
  onKeyDown: (index: number, event: KeyboardEvent<HTMLElement>) => void;
}

/** Arrow, Home and End move focus along the tabs; automatic activation also selects. */
export function useTabKeys(
  items: readonly SegmentedTab[],
  select: (value: string) => void,
  automatic: boolean,
): TabKeys {
  const refs = useRef<(HTMLElement | null)[]>([]);
  const onKeyDown = (index: number, event: KeyboardEvent<HTMLElement>): void => {
    // An anchor ignores Space; a link tab answers it as a button tab does.
    if (event.key === ' ' && items[index]?.href !== undefined) {
      event.preventDefault();
      event.currentTarget.click();
      return;
    }
    const move = tabMove(event.key);
    if (move === null) {
      return;
    }
    event.preventDefault();
    const target = moveTab(items, index, move);
    const item = items[target];
    if (!item) {
      return;
    }
    refs.current[target]?.focus();
    // A link tab is only focused: selecting it would load a page on every arrow press.
    if (automatic && item.href === undefined) {
      select(item.value);
    }
  };
  return { refs, onKeyDown };
}
