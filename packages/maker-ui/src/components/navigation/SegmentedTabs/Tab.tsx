import type { ElementType, JSX, MouseEvent } from 'react';
import { CheckIcon } from '../../../icons';
import { TabCount, TabPill } from './SegmentedTabs.styles';
import type { SegmentedTab } from './SegmentedTabs.types';
import type { TabKeys } from './useTabKeys';

const grouped = new Intl.NumberFormat('en-US');

function countText(count: number | string): string {
  return typeof count === 'number' ? grouped.format(count) : count;
}

/** What the tabs of one list share. */
export interface TabGroup {
  baseId: string;
  /** The selected value. */
  current: string;
  /** Index of the tab in the tab order. */
  stop: number;
  keys: TabKeys;
  select: (value: string) => void;
  /** The check mark belongs to pills; a segmented option shows selection by its fill. */
  showCheck: boolean;
  /** Draws the tabs that carry an `href`. */
  linkComponent: ElementType;
}

/** A click the browser should handle itself: a new tab, a new window, a download. */
function isModified(event: MouseEvent): boolean {
  return event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
}

interface TabProps {
  item: SegmentedTab;
  index: number;
  group: TabGroup;
}

export function Tab({ item, index, group }: TabProps): JSX.Element {
  const { keys, select } = group;
  const selected = item.value === group.current;
  const link = item.href !== undefined;
  const host = link ? { as: group.linkComponent, href: item.href } : { type: 'button' as const };
  const onClick = (event: MouseEvent): void => {
    if (item.disabled) {
      event.preventDefault();
    } else if (!link || !isModified(event)) {
      select(item.value);
    }
  };
  return (
    <TabPill
      {...host}
      ref={(node) => {
        keys.refs.current[index] = node;
      }}
      role="tab"
      id={item.id ?? `${group.baseId}-tab-${index}`}
      aria-selected={selected}
      aria-controls={item.controls}
      aria-disabled={item.disabled || undefined}
      tabIndex={index === group.stop ? 0 : -1}
      onClick={onClick}
      onKeyDown={(event) => keys.onKeyDown(index, event)}
    >
      {selected && group.showCheck ? <CheckIcon size={12} strokeWidth={2.4} /> : null}
      <span>{item.label}</span>
      {item.count === undefined ? null : (
        <>
          {' '}
          <TabCount>{countText(item.count)}</TabCount>
        </>
      )}
    </TabPill>
  );
}
