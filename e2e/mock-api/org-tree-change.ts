// The rules a change to the tree must pass, in the order the real API checks them
// (packages/db/src/org-units-change.ts and org-units-delete.ts).
import type { CreateOrgUnitBody, OrgUnit, UpdateOrgUnitBody } from '@open-lms/contracts';
import { BY_HAND, type StoredUnit, type Tree } from './org-tree-data.ts';
import { answerUnit, childrenOf, lineOf, membersOf } from './org-tree-read.ts';

export const MAX_LEVELS = 16;

export type UnitRefusal =
  | 'not_found'
  | 'parent_not_found'
  | 'synced'
  | 'name_taken'
  | 'division_under_team'
  | 'holds_division'
  | 'inside_itself'
  | 'too_deep'
  | 'in_use';
/** What is kept outside the tree and still points at a unit. */
export interface UsedBy {
  mappings: number;
  rules: number;
}
export interface InUse extends UsedBy {
  children: number;
  members: number;
  roles: number;
}
export type Outcome<T> =
  { ok: true; value: T } | { ok: false; refused: UnitRefusal; inUse?: InUse };
const refused = (
  reason: UnitRefusal,
  inUse?: InUse,
): { ok: false; refused: UnitRefusal; inUse?: InUse } => ({
  ok: false,
  refused: reason,
  inUse,
});

type Placement = Pick<StoredUnit, 'name' | 'kind' | 'parentId'> & { id?: string };

function parentRefusal(tree: Tree, unit: Placement): UnitRefusal | undefined {
  if (unit.parentId === null) {
    return undefined;
  }
  const parent = tree.units.get(unit.parentId);
  if (!parent) {
    return 'parent_not_found';
  }
  return unit.kind === 'division' && parent.kind === 'team' ? 'division_under_team' : undefined;
}

const nameRefusal = (tree: Tree, unit: Placement): UnitRefusal | undefined =>
  childrenOf(tree, unit.parentId).some(
    (other) => other.id !== unit.id && other.name.toLowerCase() === unit.name.toLowerCase(),
  )
    ? 'name_taken'
    : undefined;

const levelsUnder = (tree: Tree, id: string): number =>
  1 + Math.max(0, ...childrenOf(tree, id).map((child) => levelsUnder(tree, child.id)));

// The real API leaves a loop and the depth to the database, so they are found last.
function shapeRefusal(tree: Tree, unit: Placement): UnitRefusal | undefined {
  const above = unit.parentId === null ? [] : lineOf(tree, unit.parentId);
  if (above.some(({ id }) => id === unit.id)) {
    return 'inside_itself';
  }
  const own = unit.id === undefined ? 1 : levelsUnder(tree, unit.id);
  return above.length + own > MAX_LEVELS ? 'too_deep' : undefined;
}

export function createUnit(tree: Tree, body: CreateOrgUnitBody, now: string): Outcome<OrgUnit> {
  const unit = { name: body.name.trim(), kind: body.kind, parentId: body.parentId ?? null };
  const refusal = parentRefusal(tree, unit) ?? nameRefusal(tree, unit) ?? shapeRefusal(tree, unit);
  if (refusal) {
    return refused(refusal);
  }
  const id = `cccccccc-0000-4000-8000-${String(tree.units.size).padStart(12, '0')}`;
  const stored = { ...unit, id, source: BY_HAND, updatedAt: now };
  tree.units.set(id, stored);
  return { ok: true, value: answerUnit(tree, 'all', stored) };
}

/** A new parent or a new kind must suit the unit above and the units below. */
function kindRefusal(tree: Tree, current: StoredUnit, target: Placement): UnitRefusal | undefined {
  const parent = parentRefusal(tree, target);
  if (parent || target.kind === current.kind || target.kind !== 'team') {
    return parent;
  }
  const holds = childrenOf(tree, current.id).some(({ kind }) => kind === 'division');
  return holds ? 'holds_division' : undefined;
}

function patchRefusal(tree: Tree, current: StoredUnit, target: Placement): UnitRefusal | undefined {
  if (target.parentId === current.id) {
    return 'inside_itself';
  }
  const moved = target.parentId !== current.parentId;
  const placed = moved || target.kind !== current.kind;
  const named = moved || target.name !== current.name;
  const refusal =
    (placed ? kindRefusal(tree, current, target) : undefined) ??
    (named ? nameRefusal(tree, target) : undefined);
  return refusal ?? (moved ? shapeRefusal(tree, target) : undefined);
}

export function updateUnit(
  tree: Tree,
  id: string,
  patch: UpdateOrgUnitBody,
  now: string,
): Outcome<OrgUnit> {
  const current = tree.units.get(id);
  if (!current) {
    return refused('not_found');
  }
  if (current.source !== BY_HAND) {
    return refused('synced');
  }
  const target = {
    id,
    name: patch.name?.trim() ?? current.name,
    kind: patch.kind ?? current.kind,
    parentId: patch.parentId === undefined ? current.parentId : patch.parentId,
  };
  const refusal = patchRefusal(tree, current, target);
  if (refusal) {
    return refused(refusal);
  }
  Object.assign(current, target, { updatedAt: now });
  return { ok: true, value: answerUnit(tree, 'all', current) };
}

const NOT_USED: UsedBy = { mappings: 0, rules: 0 };

export function deleteUnit(tree: Tree, id: string, usedBy = NOT_USED): Outcome<null> {
  const unit = tree.units.get(id);
  if (!unit) {
    return refused('not_found');
  }
  if (unit.source !== BY_HAND) {
    return refused('synced');
  }
  const inUse = {
    children: childrenOf(tree, id).length,
    members: membersOf(tree, id),
    roles: tree.holders
      .filter(({ unitId }) => unitId === id)
      .reduce((count, { roles }) => count + roles.length, 0),
    ...usedBy,
  };
  if (Object.values(inUse).some((count) => count > 0)) {
    return refused('in_use', inUse);
  }
  tree.units.delete(id);
  return { ok: true, value: null };
}
