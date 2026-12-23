/** Where a box starts and ends down the window, as `getBoundingClientRect` gives it. */
export interface Edges {
  top: number;
  bottom: number;
}

const crossedAt = (control: Edges, edge: number): boolean =>
  control.top < edge && control.bottom > edge;

/**
 * True when an edge of the bar runs through the control: its bottom edge (part of the control
 * shows below the bar) or its top edge, which is the top of the window (part is scrolled out).
 * A control wholly under the bar, wholly below it or wholly out of the window is not cut by it.
 * `bar` is null on a page with no bar stuck to the top.
 */
export const cutByBar = (control: Edges, bar: Edges | null): boolean =>
  bar !== null && (crossedAt(control, bar.bottom) || crossedAt(control, bar.top));
