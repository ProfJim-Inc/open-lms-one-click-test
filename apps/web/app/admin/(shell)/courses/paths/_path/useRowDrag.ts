'use client';

import { useEffect, useRef, useState, type PointerEvent, type RefObject } from 'react';
import { rowsAbove, type RowDrag } from './drop';

/** A press that moves less than this is not a drag. */
const SLOP = 4;
/** So near the edge of the screen, the page scrolls along. */
const EDGE = 72;
const SCROLL_STEP = 12;

function scrollNear(y: number): void {
  if (y < EDGE) {
    window.scrollBy(0, -SCROLL_STEP);
  } else if (y > window.innerHeight - EDGE) {
    window.scrollBy(0, SCROLL_STEP);
  }
}

function indexAt(list: HTMLElement, key: string, y: number): number {
  const rows = [...list.querySelectorAll<HTMLElement>('[data-row]')];
  return rowsAbove(
    rows.filter((row) => row.dataset.row !== key).map((row) => row.getBoundingClientRect()),
    y,
  );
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
  const onPointer = (
    name: 'pointermove' | 'pointerup' | 'pointercancel',
    act: (event: globalThis.PointerEvent) => void,
  ) =>
    window.addEventListener(
      name,
      (event) => (event.pointerId === pointer ? act(event) : undefined),
      { signal },
    );
  onPointer('pointermove', (event) => move(event.clientY));
  onPointer('pointerup', release);
  onPointer('pointercancel', stop);
  window.addEventListener('blur', stop, { signal });
  window.addEventListener('keydown', (event) => (event.key === 'Escape' ? stop() : undefined), {
    signal,
  });
}

interface Follower {
  pointer: number;
  list: HTMLElement;
  key: string;
  /** Where the pointer went down. */
  startY: number;
  show: (drag: RowDrag | null) => void;
  drop: (drag: RowDrag) => void;
}

/** Follows the pointer until it is let go, and gives back the way to stop before that. */
function follow({ pointer, list, key, startY, show, drop }: Follower): () => void {
  const startScroll = window.scrollY;
  const listening = new AbortController();
  let y = startY;
  let frame = 0;
  let last: RowDrag | null = null;
  const stop = () => {
    window.cancelAnimationFrame(frame);
    listening.abort();
    show(null);
  };
  const tick = () => {
    if (last || Math.abs(y - startY) >= SLOP) {
      scrollNear(y);
      const shift = y + window.scrollY - startY - startScroll;
      last = { key, shift, index: indexAt(list, key, y) };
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

export interface RowDragging {
  drag: RowDrag | null;
  /** For the pointer going down on a handle. */
  start: (event: PointerEvent, key: string) => void;
}

/** Dragging the rows of one list by their handles, by mouse, pen or touch. Escape puts it back. */
export function useRowDrag(
  list: RefObject<HTMLElement | null>,
  drop: (drag: RowDrag) => void,
): RowDragging {
  const [drag, setDrag] = useState<RowDrag | null>(null);
  const stop = useRef<() => void>(undefined);
  useEffect(() => () => stop.current?.(), []);
  const start = (event: PointerEvent, key: string) => {
    if (event.button !== 0 || !event.isPrimary || !list.current) {
      return;
    }
    // Keeps the drag from selecting the text it passes.
    event.preventDefault();
    stop.current?.();
    stop.current = follow({
      pointer: event.pointerId,
      list: list.current,
      key,
      startY: event.clientY,
      show: setDrag,
      drop,
    });
  };
  return { drag, start };
}
