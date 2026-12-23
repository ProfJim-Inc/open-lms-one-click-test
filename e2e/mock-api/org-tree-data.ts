// The organisation tree the mock API starts with: about 3,000 units, all invented. Every test
// gets its own copy (see org-tree.ts).
import type { OrgUnitKind, OrgUnitMember, UnitRoleHolder } from '@open-lms/contracts';
import { FIXTURES } from './people-data.ts';
import { PEOPLE } from './personas.ts';

export const BY_HAND = 'manual';
export const MADE = '2026-09-14T09:00:00.000Z';

export interface StoredUnit {
  id: string;
  parentId: string | null;
  kind: OrgUnitKind;
  name: string;
  source: string;
  updatedAt: string;
}
export type StoredPerson = Pick<OrgUnitMember, 'id' | 'displayName' | 'email' | 'status'>;
export interface StoredMember {
  unitId: string;
  person: StoredPerson;
  source: string;
}
export interface StoredHolder {
  unitId: string;
  person: StoredPerson;
  roles: UnitRoleHolder['roles'];
}
export interface Tree {
  units: Map<string, StoredUnit>;
  members: StoredMember[];
  holders: StoredHolder[];
}

const idOf = (block: string, n: number): string =>
  `${block.repeat(8)}-0000-4000-8000-${String(n).padStart(12, '0')}`;
export const unitId = (n: number): string => idOf('a', n);

/** Units the journeys open by id. */
export const UNITS = {
  sales: unitId(1),
  enterprise: unitId(2),
  midMarket: unitId(3),
  support: unitId(4),
  engineering: unitId(5),
  platform: unitId(6),
  reliability: unitId(7),
  web: unitId(8),
  finance: unitId(9),
  operations: unitId(10),
  facilities: unitId(11),
  contractors: unitId(12),
  longName: unitId(13),
  /** A team with more people than two pages hold. */
  helpDesk: unitId(14),
  /** The end of the longest chain, 14 levels down. */
  deepest: unitId(3113),
} as const;
export const LONG_UNIT_NAME =
  `Donaudampfschifffahrtselektrizitaetenhauptbetriebswerk ${'and partners '.repeat(9)}`.trim();

const DIVISION: OrgUnitKind = 'division';
const TEAM: OrgUnitKind = 'team';
const NAMED: readonly [string, string | null, OrgUnitKind, string, string?][] = [
  [UNITS.sales, null, DIVISION, 'Sales'],
  [UNITS.enterprise, UNITS.sales, TEAM, 'Enterprise'],
  [UNITS.midMarket, UNITS.sales, TEAM, 'Mid-market'],
  [UNITS.support, null, DIVISION, 'Support'],
  [UNITS.engineering, null, DIVISION, 'Engineering'],
  [UNITS.platform, UNITS.engineering, DIVISION, 'Platform'],
  [UNITS.reliability, UNITS.platform, TEAM, 'Site reliability'],
  [UNITS.web, UNITS.engineering, TEAM, 'Web'],
  [UNITS.finance, null, DIVISION, 'Finance'],
  [UNITS.operations, null, DIVISION, 'Operations'],
  [UNITS.facilities, null, TEAM, 'Facilities'],
  [UNITS.contractors, null, DIVISION, 'Contractors', 'scim'],
  [UNITS.longName, UNITS.support, TEAM, LONG_UNIT_NAME],
  [UNITS.helpDesk, UNITS.support, TEAM, 'Help desk'],
];

const REGIONS = 40;
const SITES = 74;
const DEPTH = 14;

function* generated(): Generator<StoredUnit> {
  let next = 100;
  const make = (parentId: string, kind: OrgUnitKind, name: string): StoredUnit => {
    next += 1;
    return { id: unitId(next), parentId, kind, name, source: BY_HAND, updatedAt: MADE };
  };
  for (let region = 1; region <= REGIONS; region += 1) {
    const label = `Region ${String(region).padStart(2, '0')}`;
    const unit = make(UNITS.operations, DIVISION, label);
    yield unit;
    for (let site = 1; site <= SITES; site += 1) {
      yield make(unit.id, TEAM, `${label}, site ${String(site).padStart(2, '0')}`);
    }
  }
  let above: string = UNITS.finance;
  for (let level = 2; level <= DEPTH; level += 1) {
    const unit = make(above, DIVISION, `Ledger level ${level}`);
    yield unit;
    above = unit.id;
  }
}

const FIRST = ['Amara', 'Bilal', 'Chidi', 'Dalia', 'Elif', 'Farid', 'Gita', 'Hana'];
const LAST = ['Adeyemi', 'Brandt', 'Castillo', 'Dimitrov', 'Eriksen', 'Fofanah', 'Gupta'];

function invented(n: number): StoredPerson {
  const first = FIRST[n % FIRST.length];
  const last = LAST[Math.floor(n / FIRST.length) % LAST.length];
  return {
    id: idOf('b', n),
    displayName: `${first} ${last}`,
    email: `${first}.${last}.${n}@example.org`.toLowerCase(),
    status: n % 9 === 0 ? 'invited' : 'active',
  };
}

const HEADCOUNT: readonly [string, number][] = [
  [UNITS.enterprise, 14],
  [UNITS.midMarket, 9],
  [UNITS.support, 40],
  [UNITS.engineering, 3],
  [UNITS.platform, 6],
  [UNITS.reliability, 5],
  [UNITS.web, 8],
  [UNITS.finance, 11],
  [UNITS.contractors, 4],
  // Last, so the people above keep their numbers. Enough for three pages of people.
  [UNITS.helpDesk, 64],
];
/** Whom the directory sync also keeps in the help desk, beside the place made by hand. */
const ALSO_SYNCED = 101;

function seedMembers(): StoredMember[] {
  let n = 0;
  const placed = HEADCOUNT.flatMap(([unitId, count]) =>
    Array.from({ length: count }, () => {
      n += 1;
      const source = unitId === UNITS.contractors ? 'scim' : BY_HAND;
      return { unitId, person: invented(n), source };
    }),
  );
  return [...placed, { unitId: UNITS.helpDesk, person: invented(ALSO_SYNCED), source: 'scim' }];
}

export function manages(unitId: string, person: StoredPerson, source = BY_HAND): StoredHolder {
  return { unitId, person, roles: [{ role: 'manager', source, givenAt: MADE }] };
}

/** One given by hand and one by the directory sync, for the roles screen. */
const operationsManagers = (): StoredHolder[] => [
  manages(UNITS.operations, {
    id: FIXTURES.plain,
    displayName: 'Grace Mbeki',
    email: 'grace.mbeki@example.org',
    status: 'active',
  }),
  manages(
    UNITS.operations,
    {
      id: FIXTURES.twoSources,
      displayName: 'Farid Haddad',
      email: 'farid.haddad@example.org',
      status: 'active',
    },
    'scim',
  ),
];

export function seedTree(): Tree {
  const named = NAMED.map(([id, parentId, kind, name, source = BY_HAND]) => ({
    id,
    parentId,
    kind,
    name,
    source,
    updatedAt: MADE,
  }));
  const { id, displayName, email } = PEOPLE['unit-manager'];
  return {
    units: new Map([...named, ...generated()].map((unit) => [unit.id, unit])),
    members: seedMembers(),
    holders: [
      manages(UNITS.engineering, { id, displayName, email, status: 'active' }),
      manages(UNITS.sales, invented(3)),
      ...operationsManagers(),
    ],
  };
}

export const createdAt = MADE;
