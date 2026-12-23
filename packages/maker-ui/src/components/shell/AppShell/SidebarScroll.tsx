import { useTheme } from '@mui/material/styles';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { JSX, ReactNode, RefObject } from 'react';
import { ChevronDownIcon } from '../../../icons';
import { useMotionReduced } from '../../../motion/shared/MotionPreference';
import { ScrollArea, ScrollArrow, ScrollFrame } from './Sidebar.styles';

// Maker's rail moves its list by this much a click.
const STEP = { up: -96, down: 96 } as const;

type Direction = keyof typeof STEP;

interface Hidden {
  above: boolean;
  below: boolean;
}

/** Which ends of the list are out of sight; up to `slack` px is an item's own padding, not an item. */
function hiddenEnds(box: HTMLElement, slack: number): Hidden {
  const below = box.scrollHeight - box.clientHeight - box.scrollTop;
  return { above: box.scrollTop > slack, below: below > slack };
}

/** Reports when the box or its list changes size, watching the list afresh when its items change. */
function watchSizes(box: HTMLElement, onChange: () => void): () => void {
  const sizes = new ResizeObserver(onChange);
  const watch = (): void => {
    sizes.disconnect();
    [box, ...box.children].forEach((element) => sizes.observe(element));
  };
  const items = new MutationObserver(() => {
    watch();
    onChange();
  });
  watch();
  items.observe(box, { childList: true, subtree: true });
  return () => {
    sizes.disconnect();
    items.disconnect();
  };
}

function useHiddenEnds(area: RefObject<HTMLDivElement | null>): [Hidden, () => void] {
  const slack = useTheme().maker.space.xs;
  const [hidden, setHidden] = useState<Hidden>({ above: false, below: false });
  const measure = useCallback(() => {
    if (!area.current) {
      return;
    }
    const now = hiddenEnds(area.current, slack);
    setHidden((was) => (was.above === now.above && was.below === now.below ? was : now));
  }, [area, slack]);
  useEffect(() => {
    measure();
    if (!area.current || typeof ResizeObserver === 'undefined') {
      return undefined;
    }
    return watchSizes(area.current, measure);
  }, [area, measure]);
  return [hidden, measure];
}

// Moves the list, never the page, so the current page's item is on screen.
function useCurrentInView(area: RefObject<HTMLDivElement | null>, activeKey?: string): void {
  useEffect(() => {
    const box = area.current;
    const current = box?.querySelector<HTMLElement>('[aria-current="page"], [data-active="true"]');
    if (!box || !current) {
      return;
    }
    const [frame, item] = [box.getBoundingClientRect(), current.getBoundingClientRect()];
    if (item.bottom > frame.bottom || item.top < frame.top) {
      box.scrollTop += item.top - frame.top - (frame.height - item.height) / 2;
    }
  }, [area, activeKey]);
}

function Arrow(props: { direction: Direction; onClick: () => void }): JSX.Element {
  return (
    <ScrollArrow
      type="button"
      tabIndex={-1}
      aria-hidden="true"
      data-direction={props.direction}
      onClick={props.onClick}
    >
      <ChevronDownIcon />
    </ScrollArrow>
  );
}

/**
 * The sidebar's nav, scrolling inside the panel when the window is too short for it. The arrows
 * show there is more; the keyboard scrolls by moving focus, so they are for the pointer only.
 */
export function SidebarScroll(props: { activeKey?: string; children: ReactNode }): JSX.Element {
  const area = useRef<HTMLDivElement | null>(null);
  const [hidden, measure] = useHiddenEnds(area);
  const behavior = useMotionReduced() ? 'instant' : 'smooth';
  useCurrentInView(area, props.activeKey);
  const move = (direction: Direction) => () =>
    area.current?.scrollBy({ top: STEP[direction], behavior });
  return (
    <ScrollFrame>
      {hidden.above ? <Arrow direction="up" onClick={move('up')} /> : null}
      <ScrollArea ref={area} onScroll={measure}>
        {props.children}
      </ScrollArea>
      {hidden.below ? <Arrow direction="down" onClick={move('down')} /> : null}
    </ScrollFrame>
  );
}
