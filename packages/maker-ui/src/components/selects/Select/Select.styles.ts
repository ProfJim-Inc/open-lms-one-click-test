// v14 `.lb`: the list is at least 200px and never narrower than its trigger.
export const LIST_MIN_WIDTH = 200;

/** Paper width for a plain listbox under a trigger of `anchorWidth`. */
export function selectListWidth(anchorWidth: number): number {
  return Math.max(LIST_MIN_WIDTH, Math.round(anchorWidth));
}
