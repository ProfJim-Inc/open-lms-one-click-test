// The groups the mock organisation starts with. Every test gets its own copy (see people.ts).
import type { Group, Person } from '@open-lms/contracts';
import { FIXTURES } from './people-data.ts';
import { BY_HAND } from './people-rules.ts';

const MADE = '2026-10-05T09:00:00.000Z';
export const BY_SYNC = 'scim';

export interface MockMembership {
  personId: string;
  /** Who holds the person in the group. */
  sources: string[];
  addedAt: string;
}
export type MockGroup = Omit<Group, 'memberCount'> & {
  members: MockMembership[];
  /** A course enrols people through it, so it cannot be deleted. */
  inUse?: boolean;
};

/** Groups the journeys open by id. */
export const GROUP_FIXTURES = {
  byHand: '33333333-3333-4333-8333-333333333301',
  synced: '33333333-3333-4333-8333-333333333302',
  large: '33333333-3333-4333-8333-333333333303',
  empty: '33333333-3333-4333-8333-333333333304',
  longName: '33333333-3333-4333-8333-333333333305',
} as const;

const LARGE_GROUP_SIZE = 120;
const LONG_NAME = 'Donaudampfschifffahrtsgesellschaft'.repeat(5);

const member = (personId: string, ...sources: string[]): MockMembership => ({
  personId,
  sources: sources.length > 0 ? sources : [BY_HAND],
  addedAt: MADE,
});

interface Seed {
  id: string;
  name: string;
  description?: string;
  source?: string;
  members?: MockMembership[];
}

const group = ({ id, name, description, source, members }: Seed): MockGroup => ({
  id,
  name,
  description: description ?? null,
  source: source ?? BY_HAND,
  members: members ?? [],
  createdAt: MADE,
  updatedAt: MADE,
});

const TOPICS = ['Safety', 'Welcome', 'Sales', 'Support', 'Finance', 'Design', 'Legal', 'Product'];
const TOWNS = ['Accra', 'Cairo', 'Lagos', 'Lima', 'Oslo', 'Pune', 'Quito', 'Seoul'];

// Enough others for a second page of the list.
const others = (): MockGroup[] =>
  TOPICS.flatMap((topic, row) =>
    TOWNS.map((town, column) =>
      group({
        id: `44444444-4444-4444-8444-${String(row * TOWNS.length + column).padStart(12, '0')}`,
        name: `${topic} ${town}`,
      }),
    ),
  );

/** A fresh copy of the groups, with members from the people given. */
export function seedGroups(people: readonly Person[]): MockGroup[] {
  const crowd = people.slice(-LARGE_GROUP_SIZE).map((person) => member(person.id));
  return [
    group({
      id: GROUP_FIXTURES.byHand,
      name: 'Book club',
      description: 'Reads one book a month.\nNew people are welcome.',
      members: [member(FIXTURES.plain), member(FIXTURES.twoSources), member(FIXTURES.noName)],
    }),
    group({
      id: GROUP_FIXTURES.synced,
      name: 'Engineering',
      source: BY_SYNC,
      members: [
        member(FIXTURES.plain, BY_SYNC),
        member(FIXTURES.twoSources, BY_HAND, BY_SYNC),
        member(FIXTURES.invited),
        member(FIXTURES.deactivated, BY_SYNC),
      ],
    }),
    group({ id: GROUP_FIXTURES.large, name: 'All staff', members: crowd }),
    group({ id: GROUP_FIXTURES.empty, name: 'Empty group' }),
    group({
      id: GROUP_FIXTURES.longName,
      name: LONG_NAME,
      members: [member(FIXTURES.longName)],
    }),
    ...others(),
  ];
}
