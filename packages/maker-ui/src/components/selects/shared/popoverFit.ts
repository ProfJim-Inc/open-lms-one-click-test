/** Room above and below a trigger, in px, after the popover's gap and viewport margin. */
export interface TriggerSpace {
  above: number;
  below: number;
  /** The viewport between its margins: the room a popover has when it lies over its trigger. */
  whole?: number;
}

export interface PopoverFit {
  placement: 'bottom-start' | 'top-start';
  /** Height cap that keeps the whole popover on screen. */
  maxHeight: number;
}

// v14 `.lb` sits 6px off the trigger and keeps 8px from the viewport edge.
const GAP = 6;
const MARGIN = 8;
// A search field, two rows and a footer; in less, the rows are cut off.
const USABLE = 200;

/** The height a popover may take when it lies over its trigger. */
export const viewportRoom = (viewportHeight: number): number =>
  Math.max(0, viewportHeight - 2 * MARGIN);

/** Space around a trigger rectangle inside a viewport of `viewportHeight`. */
export function triggerSpace(
  rect: { top: number; bottom: number },
  viewportHeight: number,
): TriggerSpace {
  return {
    above: Math.max(0, rect.top - GAP - MARGIN),
    below: Math.max(0, viewportHeight - rect.bottom - GAP - MARGIN),
  };
}

/** True when neither side can show a usable list, as on a phone held sideways. */
export function isCramped(space: TriggerSpace, preferred: number): boolean {
  const room = Math.max(space.above, space.below);
  return space.whole !== undefined && room < Math.min(preferred, USABLE, space.whole);
}

/** Opens below while the preferred height fits there or below is the roomier side; caps the height to that side, or to the viewport when both sides are cramped. */
export function fitPopover(space: TriggerSpace, preferred: number): PopoverFit {
  const below = space.below >= preferred || space.below >= space.above;
  const side = below ? space.below : space.above;
  const room = isCramped(space, preferred) ? (space.whole ?? side) : side;
  return { placement: below ? 'bottom-start' : 'top-start', maxHeight: Math.min(preferred, room) };
}
