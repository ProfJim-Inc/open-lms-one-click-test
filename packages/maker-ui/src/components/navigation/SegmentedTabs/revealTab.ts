import { revealDelta } from '../../selects/shared/revealInList';

/**
 * Scrolls only `row` so `tab` sits clear of the `inset` px an arrow covers at each end.
 * Not `scrollIntoView`: that also scrolls the page, which would jump on load.
 */
export function revealTab(row: HTMLElement, tab: HTMLElement, inset: number): void {
  const box = row.getBoundingClientRect();
  const pill = tab.getBoundingClientRect();
  // revealDelta is written for a column: a row's left and right stand in for its top and bottom.
  const delta = revealDelta(
    { top: box.left + inset, bottom: box.right - inset },
    { top: pill.left, bottom: pill.right },
  );
  if (delta !== 0) {
    row.scrollLeft += delta;
  }
}
