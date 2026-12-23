import { useTheme } from '@mui/material/styles';
import type { JSX, ReactNode, RefObject } from 'react';
import { ChevronLeftIcon, ChevronRightIcon } from '../../../icons';
import { useScrollEdges } from '../../internal';
import { arrowZone, ScrollArrow, TabsRow } from './SegmentedTabs.styles';
import type { SegmentedTabsLabels } from './SegmentedTabs.types';
import { useRevealSelected } from './useRevealSelected';
import { useRowFocus } from './useRowFocus';

export const defaultSegmentedTabsLabels: SegmentedTabsLabels = {
  scrollBack: 'Scroll tabs back',
  scrollForward: 'Scroll tabs forward',
};

const SCROLL_STEP = 240;

const ARROWS = {
  start: { Icon: ChevronLeftIcon, label: 'scrollBack', step: -SCROLL_STEP },
  end: { Icon: ChevronRightIcon, label: 'scrollForward', step: SCROLL_STEP },
} as const;

interface ArrowProps {
  side: keyof typeof ARROWS;
  labels: SegmentedTabsLabels;
  scrollByStep: (delta: number) => void;
}

function Arrow({ side, labels, scrollByStep }: ArrowProps): JSX.Element {
  const { Icon, label, step } = ARROWS[side];
  return (
    <ScrollArrow
      variant="secondary"
      data-side={side}
      aria-label={labels[label]}
      onClick={() => scrollByStep(step)}
    >
      <Icon />
    </ScrollArrow>
  );
}

/** The ends with more pills, as the row's `data-more`; undefined when every pill fits. */
function moreSide(start: boolean, end: boolean): 'start' | 'end' | 'both' | undefined {
  if (start && end) {
    return 'both';
  }
  if (start) {
    return 'start';
  }
  return end ? 'end' : undefined;
}

export interface TabScrollerProps {
  /** The `role="tablist"` scroll box rendered as `children`. */
  row: RefObject<HTMLElement | null>;
  itemCount: number;
  /** The selected value: when it changes, its pill is brought into view. */
  current: string;
  labels?: Partial<SegmentedTabsLabels>;
  children: ReactNode;
}

/** Wraps the pill row: an arrow and a fade at each end that hides pills, none when all fit. */
export function TabScroller(props: TabScrollerProps): JSX.Element {
  const { row, itemCount, current, labels, children } = props;
  const { canScrollStart, canScrollEnd, scrollByStep } = useScrollEdges(
    row,
    'horizontal',
    itemCount,
  );
  const inset = arrowZone(useTheme());
  const active = canScrollStart || canScrollEnd;
  useRevealSelected(row, { active, current, itemCount, inset });
  const onFocus = useRowFocus(row, inset);
  const arrow = { labels: { ...defaultSegmentedTabsLabels, ...labels }, scrollByStep };
  return (
    <TabsRow data-more={moreSide(canScrollStart, canScrollEnd)} onFocus={onFocus}>
      {canScrollStart ? <Arrow side="start" {...arrow} /> : null}
      {children}
      {canScrollEnd ? <Arrow side="end" {...arrow} /> : null}
    </TabsRow>
  );
}
