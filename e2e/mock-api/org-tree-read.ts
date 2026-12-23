// What the organisation tree's reads answer, as the real API does (packages/db/src/org-units-read.ts).
// Typed against the contracts, so a changed shape fails type-check.
import type {
  OrgUnit,
  OrgUnitList,
  OrgUnitMemberList,
  OrgUnitStep,
  UnitRoleHolderList,
} from '@open-lms/contracts';
import { createdAt, type StoredUnit, type Tree } from './org-tree-data.ts';
import { inApiOrder } from './org-tree-order.ts';

/** The units a caller holds `people.read` over: everything, or these and what is below them. */
export type Scope = 'all' | readonly string[];

/** The unit and everything above it, from the unit up. */
export function lineOf(tree: Tree, id: string): StoredUnit[] {
  const line: StoredUnit[] = [];
  for (let unit = tree.units.get(id); unit; unit = tree.units.get(unit.parentId ?? '')) {
    line.push(unit);
  }
  return line;
}

export const covers = (tree: Tree, scope: Scope, id: string): boolean =>
  tree.units.has(id) &&
  (scope === 'all' || lineOf(tree, id).some((unit) => scope.includes(unit.id)));

export const childrenOf = (tree: Tree, id: string | null): StoredUnit[] =>
  [...tree.units.values()].filter((unit) => unit.parentId === id);

export const membersOf = (tree: Tree, id: string): number =>
  new Set(tree.members.filter((held) => held.unitId === id).map((held) => held.person.id)).size;

export function answerUnit(tree: Tree, scope: Scope, unit: StoredUnit): OrgUnit {
  const path: OrgUnitStep[] = lineOf(tree, unit.id)
    .slice(1)
    .filter(({ id }) => covers(tree, scope, id))
    .map(({ id, name }) => ({ id, name }))
    .reverse();
  return {
    ...unit,
    path,
    childCount: childrenOf(tree, unit.id).length,
    memberCount: membersOf(tree, unit.id),
    createdAt,
  };
}

export const findUnit = (tree: Tree, scope: Scope, id: string): OrgUnit | null => {
  const unit = tree.units.get(id);
  return unit && covers(tree, scope, id) ? answerUnit(tree, scope, unit) : null;
};

/** Pages a sorted list. The cursor is the place in it: enough for a mock no one else writes to. */
function pageOf<T>(
  rows: readonly T[],
  { cursor, limit }: Paging,
): { items: T[]; next: string | null } {
  const from = Number(Buffer.from(cursor ?? '', 'base64url').toString() || 0);
  const next = from + limit < rows.length ? String(from + limit) : null;
  return {
    items: rows.slice(from, from + limit),
    next: next === null ? null : Buffer.from(next).toString('base64url'),
  };
}

export interface Paging {
  cursor?: string;
  limit: number;
}
export interface UnitsAsked extends Paging {
  parentId?: string;
  q?: string;
}

function placed(tree: Tree, scope: Scope, { parentId, q }: UnitsAsked): StoredUnit[] {
  if (q !== undefined) {
    const text = q.toLowerCase();
    return [...tree.units.values()].filter(
      (unit) =>
        unit.name.toLowerCase().includes(text) &&
        covers(tree, scope, unit.id) &&
        (parentId === undefined ||
          lineOf(tree, unit.id)
            .slice(1)
            .some(({ id }) => id === parentId)),
    );
  }
  if (parentId !== undefined) {
    return childrenOf(tree, parentId);
  }
  return scope === 'all'
    ? childrenOf(tree, null)
    : scope
        .filter(
          (id) =>
            !lineOf(tree, id)
              .slice(1)
              .some((unit) => scope.includes(unit.id)),
        )
        .flatMap((id) => tree.units.get(id) ?? []);
}

export function listUnits(tree: Tree, scope: Scope, asked: UnitsAsked): OrgUnitList | null {
  if (asked.parentId !== undefined && !covers(tree, scope, asked.parentId)) {
    return null;
  }
  const rows = placed(tree, scope, asked).sort(inApiOrder);
  const { items, next } = pageOf(rows, asked);
  return { items: items.map((unit) => answerUnit(tree, scope, unit)), nextCursor: next };
}

export interface MembersAsked extends Paging {
  descendants: boolean;
  q?: string;
}

const nameOf = (person: { displayName: string | null; email: string }): string =>
  person.displayName ?? person.email;

export function listMembers(tree: Tree, id: string, asked: MembersAsked): OrgUnitMemberList {
  const text = asked.q?.toLowerCase() ?? '';
  const inPlace = tree.members.filter(({ unitId, person }) => {
    const here = asked.descendants
      ? lineOf(tree, unitId).some((unit) => unit.id === id)
      : unitId === id;
    return here && `${nameOf(person)} ${person.email}`.toLowerCase().includes(text);
  });
  const people = new Map(inPlace.map(({ person }) => [person.id, person]));
  const rows = [...people.values()].sort((a, b) => nameOf(a).localeCompare(nameOf(b), 'en'));
  const { items, next } = pageOf(rows, asked);
  const memberships = (personId: string) =>
    inPlace
      .filter(({ person }) => person.id === personId)
      .map(({ unitId, source }) => ({ orgUnitId: unitId, source, addedAt: createdAt }));
  return {
    items: items.map((person) => ({ ...person, memberships: memberships(person.id) })),
    nextCursor: next,
  };
}

export function listHolders(tree: Tree, id: string, paging: Paging): UnitRoleHolderList {
  const rows = tree.holders
    .filter(({ unitId }) => unitId === id)
    .map(({ person, roles }) => ({ ...person, roles }));
  const { items, next } = pageOf(rows, paging);
  return { items, nextCursor: next };
}
