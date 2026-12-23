/** One position in the rendered trail: a crumb, or the collapsed middle. */
export type CrumbSlot = { kind: 'item'; index: number } | { kind: 'collapse'; hidden: number };

/** Default trail length before the middle collapses. */
export const MAX_CRUMBS = 4;

/** All crumbs, or first, "…", last two when there are more than `max` and the trail is collapsed. */
export function visibleCrumbs(count: number, expanded: boolean, max = MAX_CRUMBS): CrumbSlot[] {
  const all = Array.from({ length: count }, (_, index): CrumbSlot => ({ kind: 'item', index }));
  if (expanded || count <= Math.max(3, max)) {
    return all;
  }
  return [
    { kind: 'item', index: 0 },
    { kind: 'collapse', hidden: count - 3 },
    { kind: 'item', index: count - 2 },
    { kind: 'item', index: count - 1 },
  ];
}
