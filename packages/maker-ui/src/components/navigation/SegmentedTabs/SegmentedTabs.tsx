import { useId, useRef } from 'react';
import type { JSX } from 'react';
import { mergeRefs, useControllableState } from '../../internal';
import { TabList } from './SegmentedTabs.styles';
import type { SegmentedTabsProps } from './SegmentedTabs.types';
import { Tab } from './Tab';
import type { TabGroup } from './Tab';
import { TabScroller } from './TabScroller';
import { tabStop } from './tabsModel';
import { useTabKeys } from './useTabKeys';

type TabState = Pick<
  SegmentedTabsProps,
  'items' | 'value' | 'defaultValue' | 'onChange' | 'activation' | 'linkComponent' | 'variant'
>;

function useTabGroup(props: TabState): TabGroup {
  const { items, value, defaultValue, onChange, activation = 'automatic', variant } = props;
  const { linkComponent = 'a' } = props;
  const baseId = useId();
  const fallback = items[tabStop(items, defaultValue)]?.value ?? '';
  const [current, select] = useControllableState({ value, defaultValue: fallback, onChange });
  const keys = useTabKeys(items, select, activation === 'automatic');
  const stop = tabStop(items, current);
  const showCheck = variant !== 'segmented';
  return { baseId, current, stop, keys, select, showCheck, linkComponent };
}

/** Maker pill tabs (v14 `.chips` with counts): roving focus, arrows, Home and End. */
export function SegmentedTabs(props: SegmentedTabsProps): JSX.Element {
  const { items, value, defaultValue, onChange, activation, linkComponent, ...rest } = props;
  const { variant, labels, ref, ...list } = rest;
  const state = { items, value, defaultValue, onChange, activation, linkComponent, variant };
  const row = useRef<HTMLDivElement>(null);
  const group = useTabGroup(state);
  const tabList = (
    <TabList
      {...list}
      ref={mergeRefs(row, ref)}
      role="tablist"
      aria-orientation="horizontal"
      data-variant={variant}
    >
      {items.map((item, index) => (
        <Tab key={item.value} item={item} index={index} group={group} />
      ))}
    </TabList>
  );
  if (variant === 'segmented') {
    return tabList;
  }
  return (
    <TabScroller row={row} itemCount={items.length} current={group.current} labels={labels}>
      {tabList}
    </TabScroller>
  );
}
