/** Who keeps a group, or holds a person in one: made by hand, a sync, or something newer. */
export type Keeper = 'hand' | 'sync' | 'other';

export const MANUAL = 'manual';

export function keptBy(source: string): Keeper {
  if (source === MANUAL) {
    return 'hand';
  }
  return source === 'scim' ? 'sync' : 'other';
}

export interface GroupAbilities {
  /** Rename or change the description. */
  edit: boolean;
  /** Add people by hand. */
  add: boolean;
  /** Remove people who were added by hand. */
  remove: boolean;
  delete: boolean;
  /** Why some of it is not offered: the viewer may only read, or a sync keeps the group. */
  limit: 'read_only' | 'synced' | null;
}

/**
 * What the screen offers. The API decides in the end; this only leaves out what it would refuse.
 * A sync's group keeps its name and its people with the sync: someone added here would be a
 * member the identity provider never sent and cannot take out. People added by hand before the
 * sync took the group over can still be removed.
 */
export function groupAbilities(source: string, canManage: boolean): GroupAbilities {
  if (!canManage) {
    return { edit: false, remove: false, add: false, delete: false, limit: 'read_only' };
  }
  const byHand = source === MANUAL;
  return {
    edit: byHand,
    remove: true,
    add: byHand,
    delete: byHand,
    limit: byHand ? null : 'synced',
  };
}

/** A removal by hand ends only the hand's hold, so it is offered only where there is one. */
export const canRemove = (may: GroupAbilities, sources: readonly string[]): boolean =>
  may.remove && sources.includes(MANUAL);
