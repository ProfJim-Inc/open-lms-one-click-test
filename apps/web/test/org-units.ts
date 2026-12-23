import type { OrgUnit, OrgUnitMember, UnitRoleHolder } from '@open-lms/contracts';

let counter = 0;
/** A fresh id each call, so units made in one test never share one by accident. */
export function anId(): string {
  counter += 1;
  return `00000000-0000-4000-8000-${String(counter).padStart(12, '0')}`;
}

/** A unit made by hand at the top of the tree, with nothing in it unless told. */
export function aUnit(overrides: Partial<OrgUnit> = {}): OrgUnit {
  return {
    id: anId(),
    parentId: null,
    kind: 'division',
    name: 'Northwind operations',
    source: 'manual',
    path: [],
    childCount: 0,
    memberCount: 0,
    createdAt: '2026-11-02T09:00:00.000Z',
    updatedAt: '2026-11-02T09:00:00.000Z',
    ...overrides,
  };
}

/** A unit placed under `parent`, with the path that follows from it. */
export function aChild(parent: OrgUnit, overrides: Partial<OrgUnit> = {}): OrgUnit {
  return aUnit({
    parentId: parent.id,
    kind: 'team',
    name: 'Harbour team',
    path: [...parent.path, { id: parent.id, name: parent.name }],
    ...overrides,
  });
}

export function aMember(overrides: Partial<OrgUnitMember> = {}): OrgUnitMember {
  return {
    id: anId(),
    displayName: 'Tomas Lindqvist',
    email: 'tomas.lindqvist@example.org',
    status: 'active',
    memberships: [{ orgUnitId: anId(), source: 'manual', addedAt: '2026-11-03T09:00:00.000Z' }],
    ...overrides,
  };
}

export function aHolder(overrides: Partial<UnitRoleHolder> = {}): UnitRoleHolder {
  return {
    id: anId(),
    displayName: 'Imani Achebe',
    email: 'imani.achebe@example.org',
    status: 'active',
    roles: [{ role: 'manager', source: 'manual', givenAt: '2026-11-04T09:00:00.000Z' }],
    ...overrides,
  };
}
