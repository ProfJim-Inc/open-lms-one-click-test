import { describe, expect, it } from 'vitest';
import { type SampleOptions } from '../context.js';
import { groupMembers, groups } from '../groups.js';
import { SAMPLE_ID_PREFIX, SAMPLE_ORGANISATION_ID, sampleId } from '../ids.js';
import { addedDaysAgo, hasLeft, personAt } from '../people.js';

const TODAY = new Date('2026-12-21T00:00:00Z');
const FIFTY: SampleOptions = { people: 50, today: TODAY };

// Enough people to hold the rare cases: one who left soon after a group was made, and so on.
const MANY: SampleOptions = { people: 2000, today: TODAY };

const made = [...groups(FIFTY)];
const joined = [...groupMembers(FIFTY)];
const manyJoined = [...groupMembers(MANY)];
const indexOf = (userId: string): number => Number.parseInt(userId.slice(-12), 16);
const called = (name: string) => made.find((g) => g.name === name);
const inGroup = (name: string) => joined.filter((m) => m.groupId === called(name)?.id);

describe('groups', () => {
  it('are six, each with an id and a name of its own in the sample organisation', () => {
    expect(made.map((g) => g.name)).toEqual([
      'First aiders',
      'Fire wardens',
      'New starters',
      'Mentors',
      'Site leads',
      'Wellbeing champions',
    ]);
    expect(new Set(made.map((g) => g.id)).size).toBe(6);
    expect(made.every((g) => g.id?.startsWith(SAMPLE_ID_PREFIX))).toBe(true);
    expect(made.every((g) => g.organisationId === SAMPLE_ORGANISATION_ID)).toBe(true);
  });

  it('are the same six however many people are made', () => {
    expect([...groups({ people: 5000, today: TODAY })]).toEqual(made);
  });

  it('include one kept by the directory over SCIM, with its id there, and the rest made by hand', () => {
    expect(made.map((g) => [g.source, g.sourceId])).toEqual([
      ['manual', null],
      ['manual', null],
      ['manual', null],
      ['manual', null],
      ['scim', 'grp-7'],
      ['manual', null],
    ]);
  });

  it('were made on different days over the last months, never today or later', () => {
    const days = made.map((g) => (TODAY.getTime() - (g.createdAt?.getTime() ?? 0)) / 86_400_000);
    expect(new Set(days.map(Math.ceil)).size).toBe(6);
    expect(Math.min(...days)).toBeGreaterThan(60);
    expect(made.every((g) => g.updatedAt?.getTime() === g.createdAt?.getTime())).toBe(true);
  });
});

describe('group members', () => {
  it('give groups of uneven sizes, one of them empty', () => {
    expect(made.map((g) => [g.name, inGroup(g.name ?? '').length])).toEqual([
      ['First aiders', 8],
      ['Fire wardens', 7],
      ['New starters', 14],
      ['Mentors', 6],
      ['Site leads', 4],
      ['Wellbeing champions', 0],
    ]);
  });

  it('are sample people in sample groups, each once in a group', () => {
    const groupIds = new Set(made.map((g) => g.id));
    expect(joined.every((m) => groupIds.has(m.groupId))).toBe(true);
    expect(joined.every((m) => m.userId === sampleId('person', indexOf(m.userId)))).toBe(true);
    expect(joined.every((m) => indexOf(m.userId) < 50)).toBe(true);
    expect(joined.every((m) => m.organisationId === SAMPLE_ORGANISATION_ID)).toBe(true);
    expect(new Set(joined.map((m) => `${m.groupId} ${m.userId}`)).size).toBe(joined.length);
  });

  it('are written by SCIM in the synced group, with no id, as SCIM writes them, and by hand in the others', () => {
    const writers = (name: string) => [
      ...new Set(inGroup(name).map((m) => `${m.source}/${m.sourceId}`)),
    ];
    expect(writers('Site leads')).toEqual(['scim/']);
    expect(writers('First aiders')).toEqual(['manual/']);
    expect(writers('New starters')).toEqual(['manual/']);
  });

  it('joined after the person was added and after the group was made, and before today', () => {
    for (const member of manyJoined) {
      const person = personAt(indexOf(member.userId), MANY);
      const group = made.find((g) => g.id === member.groupId);
      const at = member.createdAt?.getTime() ?? 0;
      expect(at).toBeGreaterThan(person.createdAt?.getTime() ?? 0);
      expect(at).toBeGreaterThan(group?.createdAt?.getTime() ?? 0);
      expect(at).toBeLessThan(TODAY.getTime());
    }
  });

  it('keep someone who left, who joined before leaving', () => {
    expect(joined.filter((m) => hasLeft(indexOf(m.userId))).length).toBeGreaterThan(0);
    for (const member of manyJoined.filter((m) => hasLeft(indexOf(m.userId)))) {
      const person = personAt(indexOf(member.userId), MANY);
      expect(member.createdAt?.getTime()).toBeLessThan(person.deactivatedAt?.getTime() ?? 0);
    }
  });

  it('put in New starters exactly the people added in the last 60 days who are still here', () => {
    const expected = Array.from({ length: 50 }, (_, index) => index).filter(
      (index) => addedDaysAgo(index) <= 60 && !hasLeft(index),
    );
    expect(inGroup('New starters').map((m) => indexOf(m.userId))).toEqual(expected);
    expect(expected.length).toBeGreaterThan(2);
  });

  it('never put in New starters someone who has left, however recently they were added', () => {
    const starters = manyJoined.filter((m) => m.groupId === called('New starters')?.id);
    const leftRecently = Array.from({ length: 2000 }, (_, index) => index).filter(
      (index) => addedDaysAgo(index) <= 60 && hasLeft(index),
    );

    expect(leftRecently.length).toBeGreaterThan(0);
    expect(starters.filter((m) => hasLeft(indexOf(m.userId)))).toEqual([]);
  });

  it('leave out someone who left before the group was made', () => {
    // Fire wardens was made 170 days ago: anyone added before that who left within days never saw it.
    const wardens = called('Fire wardens');
    const before = manyJoined.filter(
      (m) => m.groupId === wardens?.id && addedDaysAgo(indexOf(m.userId)) > 175,
    );

    expect(before.length).toBeGreaterThan(0);
    expect(before.filter((m) => hasLeft(indexOf(m.userId)))).toEqual([]);
  });

  it('leave some people in no group and put some in several', () => {
    const perPerson = new Map<string, number>();
    for (const member of joined) {
      perPerson.set(member.userId, (perPerson.get(member.userId) ?? 0) + 1);
    }
    expect(perPerson.size).toBeLessThan(50);
    expect(Math.max(...perPerson.values())).toBeGreaterThan(1);
  });

  it('are the same for the first 50 people when 5,000 are made', () => {
    const many = [...groupMembers({ people: 5000, today: TODAY })];
    expect(many.filter((m) => indexOf(m.userId) < 50)).toEqual(joined);
    expect(many.length).toBeGreaterThan(joined.length * 50);
    expect(new Set(many.map((m) => `${m.groupId} ${m.userId}`)).size).toBe(many.length);
  });
});
