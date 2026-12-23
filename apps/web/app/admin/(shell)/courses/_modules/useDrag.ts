'use client';

import { useEffect, useRef, useState, type PointerEvent, type RefObject } from 'react';
import { itemPlace, moduleIndex, type Drag, type ModuleSpan } from './drop';

/** A press that moves less than this is not a drag. */
const SLOP = 4;
/** So near the edge of the screen, the page scrolls along. */
const EDGE = 72;
const SCROLL_STEP = 12;

const spanOf = (row: HTMLElement, key: string | undefined) => {
  const { top, bottom } = row.getBoundingClientRect();
  return { key: key ?? '', top, bottom };
};

const rowsIn = (root: HTMLElement, selector: string): HTMLElement[] => [
  ...root.querySelectorAll<HTMLElement>(selector),
];

const measure = (list: HTMLElement): ModuleSpan[] =>
  rowsIn(list, '[data-module]').map((module) => ({
    ...spanOf(module, module.dataset.module),
    items: rowsIn(module, '[data-item]').map((item) => spanOf(item, item.dataset.item)),
  }));

type Dragged = Pick<Drag, 'of' | 'key'>;

function dragAt(list: HTMLElement, { of, key }: Dragged, y: number, shift: number): Drag | null {
  const spans = measure(list);
  if (of === 'module') {
    return { of, key, shift, index: moduleIndex(spans, key, y) };
  }
  const place = itemPlace(spans, key, y);
  return place ? { of, key, shift, place } : null;
}

function scrollNear(y: number): void {
  if (y < EDGE) {
    window.scrollBy(0, -SCROLL_STEP);
  } else if (y > window.innerHeight - EDGE) {
    window.scrollBy(0, SCROLL_STEP);
  }
}

interface Follower {
  pointer: number;
  list: HTMLElement;
  dragged: Dragged;
  /** Where the pointer went down. */
  startY: number;
  show: (drag: Drag | null) => void;
  drop: (drag: Drag) => void;
}

interface Heard {
  /** The one that drags. Another finger on the screen changes nothing. */
  pointer: number;
  move: (y: number) => void;
  release: () => void;
  stop: () => void;
}

/** Hears the pointer wherever it goes, and all that ends a drag before it is let go. */
function listen(signal: AbortSignal, { pointer, move, release, stop }: Heard): void {
  const on = <K extends keyof WindowEventMap>(name: K, act: (event: WindowEventMap[K]) => void) =>
    window.addEventListener(name, act, { signal });
  const onPointer = (
    name: 'pointermove' | 'pointerup' | 'pointercancel',
    act: (event: globalThis.PointerEvent) => void,
  ) => on(name, (event) => (event.pointerId === pointer ? act(event) : undefined));
  onPointer('pointermove', (event) => move(event.clientY));
  onPointer('pointerup', release);
  onPointer('pointercancel', stop);
  on('blur', stop);
  on('keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      stop();
    }
  });
}

/** Follows the pointer until it is let go, and gives back the way to stop before that. */
function follow({ pointer, list, dragged, startY, show, drop }: Follower): () => void {
  const startScroll = window.scrollY;
  const listening = new AbortController();
  let y = startY;
  let frame = 0;
  let last: Drag | null = null;
  const stop = () => {
    window.cancelAnimationFrame(frame);
    listening.abort();
    show(null);
  };
  const tick = () => {
    if (last || Math.abs(y - startY) >= SLOP) {
      scrollNear(y);
      last = dragAt(list, dragged, y, y + window.scrollY - startY - startScroll);
      show(last);
    }
    frame = window.requestAnimationFrame(tick);
  };
  listen(listening.signal, {
    pointer,
    move: (to) => {
      y = to;
    },
    release: () => {
      const landed = last;
      stop();
      if (landed) {
        drop(landed);
      }
    },
    stop,
  });
  frame = window.requestAnimationFrame(tick);
  return stop;
}

export interface Dragging {
  drag: Drag | null;
  /** For the pointer going down on a handle. */
  start: (event: PointerEvent, dragged: Dragged) => void;
}

/** Dragging modules and items by their handles, by mouse, pen or touch. Escape puts it back. */
export function useDrag(list: RefObject<HTMLElement | null>, drop: (drag: Drag) => void): Dragging {
  const [drag, setDrag] = useState<Drag | null>(null);
  const stop = useRef<() => void>(undefined);
  useEffect(() => () => stop.current?.(), []);
  const start = (event: PointerEvent, dragged: Dragged) => {
    if (event.button !== 0 || !event.isPrimary || !list.current) {
      return;
    }
    // Keeps the drag from selecting the text it passes.
    event.preventDefault();
    stop.current?.();
    stop.current = follow({
      pointer: event.pointerId,
      list: list.current,
      dragged,
      startY: event.clientY,
      show: setDrag,
      drop,
    });
  };
  return { drag, start };
}
