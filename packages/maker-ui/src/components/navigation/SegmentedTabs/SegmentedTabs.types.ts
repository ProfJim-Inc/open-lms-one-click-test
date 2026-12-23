import type { ElementType, HTMLAttributes, ReactNode, Ref } from 'react';

export interface SegmentedTab {
  value: string;
  label: ReactNode;
  /** Shown after the label, "Learners 864"; numbers are grouped (12,480). */
  count?: number | string;
  disabled?: boolean;
  /** Makes the tab a real link (open in a new tab, copy the address), drawn through `linkComponent`. */
  href?: string;
  /** Id of the tab panel this tab controls (`aria-controls`). */
  controls?: string;
  /** Tab element id, so a panel can point back with `aria-labelledby`; generated when absent. */
  id?: string;
}

/** Every string SegmentedTabs renders; pass a partial set to translate. */
export interface SegmentedTabsLabels {
  /** Name of the arrow that scrolls a crowded pill row back. */
  scrollBack: string;
  /** Name of the arrow that scrolls a crowded pill row forward. */
  scrollForward: string;
}

export interface SegmentedTabsProps extends Omit<
  HTMLAttributes<HTMLDivElement>,
  'onChange' | 'defaultValue'
> {
  items: readonly SegmentedTab[];
  /** Selected tab (controlled). */
  value?: string;
  /** Initially selected tab (uncontrolled); defaults to the first enabled tab. */
  defaultValue?: string;
  onChange?: (value: string) => void;
  /** automatic (default): arrows select; manual: arrows move focus, Enter or Space selects. */
  activation?: 'automatic' | 'manual';
  /** pills (default): a scrolling row of chips; segmented: equal-width options filling a track, for 2-3 modes. */
  variant?: 'pills' | 'segmented';
  /** Element for tabs that carry an `href`, such as a router Link. Defaults to `a`. */
  linkComponent?: ElementType;
  /** Translated strings; missing keys use the English defaults. */
  labels?: Partial<SegmentedTabsLabels>;
  ref?: Ref<HTMLDivElement>;
}
