interface Edges {
  top: number;
  bottom: number;
}

/** Pixels to scroll the list so the option is fully inside it (negative scrolls up). */
export function revealDelta(list: Edges, option: Edges): number {
  if (option.top < list.top) {
    return option.top - list.top;
  }
  return option.bottom > list.bottom ? option.bottom - list.bottom : 0;
}

/**
 * Scrolls only `list` to show `option`. Not `scrollIntoView`: that also scrolls the page, and while
 * a popover is still being placed it jumps the page to wherever the list briefly sits.
 */
export function revealInList(list: HTMLElement, option: HTMLElement): void {
  const delta = revealDelta(list.getBoundingClientRect(), option.getBoundingClientRect());
  if (delta !== 0) {
    list.scrollTop += delta;
  }
}
