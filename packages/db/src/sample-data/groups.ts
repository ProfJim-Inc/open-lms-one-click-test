import { type groupMembers as groupMembersTable, type groups as groupsTable } from '../schema.js';
import { chance, daysBefore, pick, type SampleOptions } from './context.js';
import { SAMPLE_ORGANISATION_ID, sampleId } from './ids.js';
import { addedDaysAgo, hasLeft } from './people.js';

type NewGroup = typeof groupsTable.$inferInsert;
type NewGroupMember = typeof groupMembersTable.$inferInsert;

interface Kind {
  name: string;
  description: string | null;
  /** Who is in it: about this many in a hundred, or everyone added in the last so many days. */
  members: { percent: number } | { addedWithinDays: number };
  /** Its id in the company directory, which keeps it in step over SCIM; made by hand when there is none. */
  syncedAs?: string;
}

const KINDS: readonly Kind[] = [
  { name: 'First aiders', description: 'Hold a first aid certificate.', members: { percent: 16 } },
  { name: 'Fire wardens', description: 'One for each floor.', members: { percent: 10 } },
  { name: 'New starters', description: null, members: { addedWithinDays: 60 } },
  { name: 'Mentors', description: 'Offered to mentor a starter.', members: { percent: 12 } },
  {
    name: 'Site leads',
    description: 'Kept in step with the company directory.',
    members: { percent: 8 },
    syncedAs: 'grp-7',
  },
  { name: 'Wellbeing champions', description: 'Nobody has joined yet.', members: { percent: 0 } },
];

const MADE_DAYS_AGO = (group: number): number => 190 - group * 20;

export function* groups({ today }: SampleOptions): Generator<NewGroup> {
  for (const [index, { name, description, syncedAs }] of KINDS.entries()) {
    const createdAt = daysBefore(today, MADE_DAYS_AGO(index));
    yield {
      id: sampleId('group', index),
      organisationId: SAMPLE_ORGANISATION_ID,
      name,
      description,
      source: syncedAs ? 'scim' : 'manual',
      sourceId: syncedAs ?? null,
      createdAt,
      updatedAt: createdAt,
    };
  }
}

function isMember(person: number, group: number): boolean {
  const { members } = KINDS[group];
  if ('addedWithinDays' in members) {
    return addedDaysAgo(person) <= members.addedWithinDays && !hasLeft(person);
  }
  return chance(person * KINDS.length + group, 50, members.percent);
}

/**
 * How long ago the person joined, or nothing when they could not have: someone who left joined in
 * their first days, before leaving, and nobody joins a group before it was made.
 */
function joinedDaysAgo(person: number, group: number): number | undefined {
  const slot = person * KINDS.length + group;
  const added = addedDaysAgo(person);
  const made = MADE_DAYS_AGO(group);
  const daysAgo = hasLeft(person)
    ? added - 1 - pick(slot, 51, 4)
    : 1 + pick(slot, 51, Math.min(added, made) - 1);
  return daysAgo < made ? daysAgo : undefined;
}

function member(person: number, group: number, daysAgo: number, today: Date): NewGroupMember {
  const { syncedAs } = KINDS[group];
  return {
    groupId: sampleId('group', group),
    userId: sampleId('person', person),
    organisationId: SAMPLE_ORGANISATION_ID,
    // As the SCIM functions write a member: the group's source, with no id of its own.
    source: syncedAs ? 'scim' : 'manual',
    sourceId: '',
    // In the evening, so it is after the person was added even when that was the day before.
    createdAt: daysBefore(today, daysAgo, 18 * 60 + pick(person * KINDS.length + group, 52, 180)),
  };
}

export function* groupMembers({ people, today }: SampleOptions): Generator<NewGroupMember> {
  for (let person = 0; person < people; person += 1) {
    for (let group = 0; group < KINDS.length; group += 1) {
      const daysAgo = isMember(person, group) ? joinedDaysAgo(person, group) : undefined;
      if (daysAgo !== undefined) {
        yield member(person, group, daysAgo, today);
      }
    }
  }
}
