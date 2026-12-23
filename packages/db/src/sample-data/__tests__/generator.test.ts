import { describe, expect, it } from 'vitest';
import { consentAnswers, currentConsents } from '../consents.js';
import { type SampleOptions } from '../context.js';
import { courses, enrolments } from '../courses.js';
import { SAMPLE_ID_PREFIX, SAMPLE_ORGANISATION_ID, sampleId } from '../ids.js';
import { DOORS, people, standingOf } from '../people.js';
import { HELD, roles } from '../roles.js';
import { SECTIONS } from '../sections.js';
import { jobRoles, levels, profiles, skills, targets } from '../skills.js';
import { IN_TWO_TEAMS, members, unitId, units } from '../units.js';

const TODAY = new Date('2026-12-21T00:00:00Z');
const FIFTY: SampleOptions = { people: 50, today: TODAY };
const DAY = 24 * 60 * 60 * 1000;
// The roles the API knows (packages/contracts); this package does not depend on that one.
const ROLES = ['it_admin', 'admin', 'author', 'manager', 'auditor'];

const all = <T>(rows: Iterable<T>): T[] => [...rows];
const tally = <T>(rows: T[], key: (row: T) => string): Record<string, number> =>
  rows.reduce<Record<string, number>>((counts, row) => {
    counts[key(row)] = (counts[key(row)] ?? 0) + 1;
    return counts;
  }, {});
const person = (index: number) => sampleId('person', index);

const everyone = all(people(FIFTY));
const tree = all(units(FIFTY));
const seats = all(members(FIFTY));
const held = all(roles(FIFTY));
const catalogue = all(courses(FIFTY));
const enrolled = all(enrolments(FIFTY));

describe('the same input', () => {
  it('gives the same rows in every section', () => {
    for (const { rows } of SECTIONS) {
      expect(all(rows(FIFTY))).toEqual(all(rows({ ...FIFTY })));
    }
  });

  it('gives the same first 50 people whether 50 or 5,000 are made', () => {
    const more = { people: 5000, today: TODAY };
    expect(all(people(more)).slice(0, 50)).toEqual(everyone);
    expect(all(enrolments(more)).filter((e) => e.userId === person(7))).toEqual(
      enrolled.filter((e) => e.userId === person(7)),
    );
  });

  it('only adds rows when more people are made: every row of the 50 is still there', () => {
    const more = { people: 5000, today: TODAY };
    for (const { name, rows } of SECTIONS) {
      const larger = new Set(all(rows(more)).map((row) => JSON.stringify(row)));
      const missing = all(rows(FIFTY)).filter((row) => !larger.has(JSON.stringify(row)));
      expect([name, missing]).toEqual([name, []]);
    }
  });

  it('moves every date by a day when today moves by a day', () => {
    const nextDay = { people: 50, today: new Date(TODAY.getTime() + DAY) };
    const shifted = all(people(nextDay)).map((p) => p.createdAt?.getTime());
    expect(shifted).toEqual(everyone.map((p) => (p.createdAt?.getTime() ?? 0) + DAY));
  });

  it('never reads the clock: no date is after the today that was given', () => {
    const longAgo = { people: 50, today: new Date('2001-02-03T00:00:00Z') };
    const dates = SECTIONS.flatMap(({ rows }) =>
      all(rows(longAgo)).flatMap((row) => Object.values(row).filter((v) => v instanceof Date)),
    );
    expect(dates.length).toBeGreaterThan(300);
    expect(dates.filter((date) => date > longAgo.today)).toEqual([]);
  });
});

describe('ids', () => {
  it('all start with the sample prefix and are laid out as version 4 UUIDs', () => {
    const ids = [...everyone, ...tree, ...held, ...catalogue, ...enrolled].map((row) => row.id);
    const v4 = /^5eed5eed-[0-9a-f]{4}-4[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/;
    expect(ids.filter((id) => !v4.test(id ?? ''))).toEqual([]);
    expect(SAMPLE_ORGANISATION_ID.startsWith(SAMPLE_ID_PREFIX)).toBe(true);
  });

  it('are never used twice', () => {
    const ids = [...everyone, ...tree, ...held, ...catalogue, ...enrolled].map((row) => row.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('put every row in the sample organisation', () => {
    const rows = SECTIONS.flatMap(({ rows: make }) => all(make(FIFTY))) as {
      organisationId?: string;
    }[];
    expect(rows.filter((row) => row.organisationId !== SAMPLE_ORGANISATION_ID)).toEqual([]);
  });
});

describe('people', () => {
  it('are exactly as many as asked for', () => {
    expect(everyone).toHaveLength(50);
    expect(all(people({ people: 137, today: TODAY }))).toHaveLength(137);
  });

  it('have invented names at an address that can never receive mail', () => {
    expect(everyone.slice(0, 3).map((p) => [p.displayName, p.email])).toEqual([
      ['Ada Alder', 'ada.alder@example.test'],
      ['Bram Birch', 'bram.birch@example.test'],
      ['Cleo Cedar', 'cleo.cedar@example.test'],
    ]);
    expect(everyone.filter((p) => !/^[a-z]+\.[a-z]+@example\.test$/.test(p.email))).toEqual([]);
  });

  it('have one address each, also among 100,000', () => {
    const emails = all(people({ people: 100_000, today: TODAY })).map((p) => p.email);
    expect(new Set(emails).size).toBe(100_000);
    expect(emails.filter((email) => email !== email.toLowerCase())).toEqual([]);
  });

  it('are in every state a person can be in', () => {
    expect(tally(everyone, (p) => standingOf(everyone.indexOf(p)))).toEqual({
      door: 6,
      active: 31,
      invited: 7,
      synced: 2,
      left: 2,
      'left-unseen': 2,
    });
    expect(tally(everyone, (p) => p.status ?? '')).toEqual({
      invited: 15,
      active: 31,
      deactivated: 4,
    });
  });

  it('carry the date they were deactivated exactly when they are deactivated', () => {
    for (const p of everyone) {
      expect(p.deactivatedAt !== null).toBe(p.status === 'deactivated');
    }
  });

  it('have a sign-in id only where one could have been set', () => {
    const withId = (standing: string) =>
      everyone.filter((p, i) => standingOf(i) === standing && p.externalId !== null).length;
    expect([withId('door'), withId('invited'), withId('left-unseen')]).toEqual([0, 0, 0]);
    expect([withId('active'), withId('synced'), withId('left')]).toEqual([31, 2, 2]);
  });

  it('include some from an import and some from the directory, with their ids, and the rest added by hand', () => {
    const imported = everyone.filter((p) => p.source === 'import');
    expect(imported.length).toBeGreaterThan(3);
    expect(imported.filter((p) => !p.sourceId)).toEqual([]);
    expect(everyone.filter((p) => p.source === 'manual' && p.sourceId !== null)).toEqual([]);
    expect(new Set(everyone.map((p) => p.source))).toEqual(new Set(['manual', 'import', 'scim']));
    expect(everyone.filter((p) => p.source !== 'scim' && (p.scimUserName ?? p.scimName))).toEqual(
      [],
    );
  });

  it('include three put in by the directory over SCIM, one never signed in and one with no name', () => {
    const provisioned = everyone.filter((p) => p.source === 'scim');
    expect(provisioned.map((p) => [everyone.indexOf(p), p.status, p.sourceId])).toEqual([
      [6, 'invited', 'dir-2006'],
      [22, 'active', 'dir-2022'],
      [38, 'active', 'dir-2038'],
    ]);
    expect(provisioned.every((p) => p.scimUserName === p.email && !p.scimDeletedAt)).toBe(true);
    expect(provisioned.map((p) => p.scimName)).toEqual([
      { givenName: 'Gus', familyName: 'Grove', formatted: 'Gus Grove' },
      { givenName: 'Cleo', familyName: 'Birch', formatted: 'Cleo Birch' },
      null,
    ]);
    expect(provisioned[2].displayName).toBeNull();
  });

  it('include someone with no name yet', () => {
    expect(everyone.filter((p) => p.displayName === null).length).toBeGreaterThan(0);
  });

  it('were added over the last six months and never left before they came', () => {
    const months = new Set(everyone.map((p) => p.createdAt?.toISOString().slice(0, 7)));
    expect(months.size).toBeGreaterThanOrEqual(5);
    for (const p of everyone) {
      expect(p.createdAt && p.createdAt < TODAY).toBe(true);
      expect(!p.deactivatedAt || (p.createdAt && p.deactivatedAt > p.createdAt)).toBe(true);
      expect(!p.deactivatedAt || p.deactivatedAt < TODAY).toBe(true);
    }
  });
});

describe('the people a developer can sign in as', () => {
  it('are the first six, invited and with no sign-in id, so a first sign-in links to them', () => {
    expect(DOORS).toBe(6);
    for (const p of everyone.slice(0, DOORS)) {
      expect([p.status, p.externalId, p.source]).toEqual(['invited', null, 'manual']);
    }
  });

  it('hold, in order: IT admin, admin, author, manager, manager of one team, nothing', () => {
    const of = (index: number) =>
      held.filter((r) => r.userId === person(index)).map((r) => [r.role, r.orgUnitId]);
    expect([of(0), of(1), of(2), of(3), of(4), of(5)]).toEqual([
      [['it_admin', null]],
      [['admin', null]],
      [['author', null]],
      [['manager', null]],
      [['manager', unitId('care')]],
      [],
    ]);
  });
});

describe('the tree', () => {
  const byId = new Map(tree.map((u) => [u.id, u]));
  const depthOf = (id: string | null | undefined): number =>
    id ? 1 + depthOf(byId.get(id)?.parentId) : 0;
  const size = (key: string) => seats.filter((m) => m.orgUnitId === unitId(key)).length;

  it('has divisions and teams, three levels deep', () => {
    expect(tally(tree, (u) => u.kind)).toEqual({ division: 4, team: 9 });
    expect(Math.max(...tree.map((u) => depthOf(u.id)))).toBe(3);
  });

  it('lists every parent before its children', () => {
    const seen = new Set<string>();
    for (const u of tree) {
      expect(u.parentId === null || seen.has(u.parentId ?? '')).toBe(true);
      seen.add(u.id ?? '');
    }
  });

  it('has teams of uneven size and exactly one with nobody in it', () => {
    const sizes = tree
      .filter((u) => u.kind === 'team')
      .map((u) => seats.filter((m) => m.orgUnitId === u.id).length);
    expect([...sizes].sort((a, b) => a - b)).toEqual([0, 3, 3, 3, 4, 4, 7, 10, 11]);
    expect(size('night')).toBe(0);
  });

  it('has a division with a member of its own, a team under a team and a team under nothing', () => {
    expect(size('field')).toBe(1);
    expect(byId.get(unitId('platform'))?.parentId).toBe(unitId('engineering'));
    expect(byId.get(unitId('leadership'))?.parentId).toBeNull();
  });

  it('has one person in two teams and three people in none', () => {
    const perPerson = tally(seats, (m) => m.userId);
    expect(Object.entries(perPerson).filter(([, n]) => n > 1)).toEqual([[person(IN_TWO_TEAMS), 2]]);
    expect(everyone.filter((p) => !perPerson[p.id ?? '']).length).toBe(3);
  });

  it('has one unit that came from an import, with its id there', () => {
    expect(tree.filter((u) => u.source !== 'manual').map((u) => [u.name, u.sourceId])).toEqual([
      ['Finance', 'dept-40'],
    ]);
  });

  it('grows by whole teams and divisions when more people are made', () => {
    const big = { people: 1000, today: TODAY };
    const bigTree = all(units(big));
    const ids = new Set(bigTree.map((u) => u.id));
    expect(bigTree.length).toBe(13 + 80 + 8);
    expect(ids.size).toBe(bigTree.length);
    expect(all(members(big)).filter((m) => !ids.has(m.orgUnitId))).toEqual([]);
    expect(bigTree.filter((u) => u.parentId && !ids.has(u.parentId))).toEqual([]);
  });
});

describe('roles', () => {
  const overAll = held.filter((r) => r.orgUnitId === null);

  it('are each held by someone over the whole organisation', () => {
    expect(tally(overAll, (r) => r.role)).toEqual({
      it_admin: 1,
      admin: 2,
      author: 4,
      manager: 5,
      auditor: 1,
    });
    expect(Object.keys(tally(overAll, (r) => r.role)).sort()).toEqual([...ROLES].sort());
  });

  // An active IT admin with a sign-in id makes BOOTSTRAP_ADMIN_EMAIL do nothing (first-admin.ts).
  it('include one IT admin, who has never signed in', () => {
    const [admin] = overAll.filter((r) => r.role === 'it_admin');
    expect(everyone.find((p) => p.id === admin.userId)).toMatchObject({
      status: 'invited',
      externalId: null,
    });
  });

  it('are held over a team and over a division as well', () => {
    const kinds = held
      .filter((r) => r.orgUnitId !== null)
      .map((r) => tree.find((u) => u.id === r.orgUnitId)?.kind);
    expect(tally(kinds, (kind) => kind ?? 'missing')).toEqual({ team: 6, division: 1 });
  });

  it('include a person with two roles, one over two units, and one given by two sources', () => {
    const of = (index: number) => held.filter((r) => r.userId === person(index));
    expect(of(7).map((r) => r.role)).toEqual(['admin', 'author']);
    expect(of(36).map((r) => r.orgUnitId)).toEqual([unitId('engineering'), unitId('platform')]);
    expect(of(12).map((r) => r.source)).toEqual(['manual', 'sign-in-group']);
  });

  it('include one still on record for someone who has left', () => {
    const gone = everyone.filter((p) => p.status === 'deactivated').map((p) => p.id);
    expect(held.filter((r) => gone.includes(r.userId)).length).toBe(1);
  });

  it('stay the same whatever the number of people', () => {
    expect(all(roles({ people: 5000, today: TODAY }))).toEqual(held);
    expect(held).toHaveLength(HELD.length);
  });
});

describe('courses', () => {
  const enrolledIn = (title: string) => {
    const course = catalogue.find((c) => c.title === title);
    return enrolled.filter((e) => e.courseId === course?.id).length;
  };

  it('are published or not', () => {
    expect(tally(catalogue, (c) => String(c.published))).toEqual({ true: 6, false: 2 });
  });

  it('include a published one nobody is enrolled in and a draft nobody was ever enrolled in', () => {
    expect([enrolledIn('Food hygiene level 1'), enrolledIn('Leading a team')]).toEqual([0, 0]);
  });

  it('include a withdrawn one that kept its enrolments', () => {
    expect(catalogue.find((c) => c.title === 'Lone working')?.published).toBe(false);
    expect(enrolledIn('Lone working')).toBeGreaterThan(5);
  });
});

describe('enrolments', () => {
  const personOf = (userId: string) => everyone.findIndex((p) => p.id === userId);

  it('are open or completed', () => {
    const state = tally(enrolled, (e) => (e.completedAt ? 'completed' : 'open'));
    expect(state.completed).toBeGreaterThan(20);
    expect(state.open).toBeGreaterThan(20);
  });

  it('hold a person once per course', () => {
    expect(new Set(enrolled.map((e) => `${e.userId} ${e.courseId}`)).size).toBe(enrolled.length);
  });

  it('were made over the last few months', () => {
    expect(
      new Set(enrolled.map((e) => e.createdAt?.toISOString().slice(0, 7))).size,
    ).toBeGreaterThanOrEqual(5);
  });

  it('start after the person was added and finish after they start, before today', () => {
    for (const e of enrolled) {
      const added = everyone[personOf(e.userId)].createdAt as Date;
      expect(e.createdAt && e.createdAt > added).toBe(true);
      expect(e.createdAt && e.createdAt < TODAY).toBe(true);
      expect(!e.completedAt || (e.createdAt && e.completedAt > e.createdAt)).toBe(true);
      expect(!e.completedAt || e.completedAt < TODAY).toBe(true);
    }
  });

  it('are finished the same day by some and weeks later by others', () => {
    const days = enrolled
      .filter((e) => e.completedAt)
      .map((e) =>
        Math.floor(((e.completedAt as Date).getTime() - (e.createdAt as Date).getTime()) / DAY),
      );
    expect(Math.min(...days)).toBe(0);
    expect(Math.max(...days)).toBeGreaterThan(13);
  });

  it('are finished only by people who have signed in', () => {
    const finishedBy = new Set(
      enrolled.filter((e) => e.completedAt).map((e) => standingOf(personOf(e.userId))),
    );
    expect([...finishedBy].sort()).toEqual(['active', 'left']);
  });

  it('hold nothing dated after a person left', () => {
    for (const e of enrolled) {
      const left = everyone[personOf(e.userId)].deactivatedAt;
      expect(
        !left || ((e.createdAt as Date) < left && (!e.completedAt || e.completedAt < left)),
      ).toBe(true);
    }
  });

  it('exist for people who left and people who never signed in', () => {
    const of = new Set(enrolled.map((e) => standingOf(personOf(e.userId))));
    expect([...of].sort()).toEqual(['active', 'door', 'invited', 'left', 'left-unseen', 'synced']);
  });

  it('leave some people with none and give one person every course that takes them', () => {
    const perPerson = tally(enrolled, (e) => e.userId);
    expect(everyone.filter((p) => !perPerson[p.id ?? '']).length).toBe(5);
    expect(Math.max(...Object.values(perPerson))).toBe(6);
    expect(perPerson[person(8)]).toBe(6);
  });
});

describe('skills', () => {
  const vocabulary = all(skills(FIFTY));
  const jobs = all(jobRoles(FIFTY));
  const wanted = all(targets(FIFTY));
  const profiled = all(profiles(FIFTY));
  const levelled = all(levels(FIFTY));

  it('have one name each, some with no description', () => {
    expect(new Set(vocabulary.map((s) => s.name.toLowerCase())).size).toBe(vocabulary.length);
    expect(tally(vocabulary, (s) => (s.description ? 'described' : 'bare'))).toEqual({
      described: 7,
      bare: 2,
    });
  });

  it('include one that no job role targets and nobody has a level in', () => {
    const used = new Set([...wanted.map((t) => t.skillId), ...levelled.map((l) => l.skillId)]);
    expect(vocabulary.filter((s) => !used.has(s.id ?? '')).map((s) => s.name)).toEqual([
      'Negotiation',
    ]);
  });

  it('have job roles, one from an import and one nobody holds and nothing targets', () => {
    expect(jobs.filter((j) => j.source === 'import').map((j) => j.sourceId)).toEqual(['job-210']);
    const used = new Set([...wanted.map((t) => t.jobRoleId), ...profiled.map((p) => p.jobRoleId)]);
    expect(jobs.filter((j) => !used.has(j.id ?? '')).map((j) => j.name)).toEqual(['Apprentice']);
  });

  it('have targets across the whole range, once per job role and skill', () => {
    expect(new Set(wanted.map((t) => t.targetLevel))).toEqual(new Set([1, 2, 3, 4, 5]));
    expect(new Set(wanted.map((t) => `${t.jobRoleId} ${t.skillId}`)).size).toBe(wanted.length);
  });

  it('give most people a profile, some with no job role, and some people none', () => {
    expect(profiled.length).toBe(42);
    expect(profiled.filter((p) => p.jobRoleId === null).length).toBe(6);
  });

  it('have levels across the whole range, set by every kind of activity, once per skill', () => {
    expect(new Set(levelled.map((l) => l.level))).toEqual(new Set([1, 2, 3, 4, 5]));
    expect(new Set(levelled.map((l) => l.source))).toEqual(
      new Set(['assessment', 'coach', 'roleplay', 'manual']),
    );
    expect(new Set(levelled.map((l) => `${l.userId} ${l.skillId}`)).size).toBe(levelled.length);
  });

  it('have levels above a target, below a target, and in a skill with no target for the job', () => {
    const jobOf = new Map(profiled.map((p) => [p.userId, p.jobRoleId]));
    const gap = (l: (typeof levelled)[number]) => {
      const target = wanted.find(
        (t) => t.jobRoleId === jobOf.get(l.userId) && t.skillId === l.skillId,
      );
      return target ? Math.sign(l.level - target.targetLevel) : 'none';
    };
    expect(new Set(levelled.map(gap))).toEqual(new Set([-1, 0, 1, 'none']));
  });

  it('have levels only for people with a profile', () => {
    const withProfile = new Set(profiled.map((p) => p.userId));
    expect(levelled.filter((l) => !withProfile.has(l.userId))).toEqual([]);
  });
});

describe('consent answers', () => {
  const history = all(consentAnswers(FIFTY));
  const current = all(currentConsents(FIFTY));
  const indexOf = (userId: string) => everyone.findIndex((p) => p.id === userId);
  const key = (row: { userId: string; source: string }) => `${row.userId} ${row.source}`;

  it('were given for every outside source, some yes and some no', () => {
    expect(Object.keys(tally(history, (e) => e.source)).sort()).toEqual([
      'crm',
      'docs',
      'hr',
      'tickets',
    ]);
    expect(Object.keys(tally(current, (c) => String(c.granted))).sort()).toEqual(['false', 'true']);
  });

  it('have one current answer for each person and source that ever answered', () => {
    expect(new Set(current.map(key)).size).toBe(current.length);
    expect(new Set(current.map(key))).toEqual(new Set(history.map(key)));
    expect(current.length).toBeGreaterThan(40);
  });

  it('keep the last answer given as the current one, with its moment', () => {
    for (const now of current) {
      const given = history
        .filter((e) => key(e) === key(now))
        .sort((a, b) => (a.recordedAt?.getTime() ?? 0) - (b.recordedAt?.getTime() ?? 0));
      const last = given[given.length - 1];
      expect([now.granted, now.updatedAt]).toEqual([last.granted, last.recordedAt]);
    }
  });

  it('include people who changed their mind, whose history holds both answers', () => {
    const twice = current.filter((now) => history.filter((e) => key(e) === key(now)).length === 2);
    expect(twice.length).toBeGreaterThan(3);
    for (const now of twice) {
      const [first, second] = history.filter((e) => key(e) === key(now));
      expect(first.granted).toBe(!second.granted);
      expect(first.recordedAt?.getTime()).toBeLessThan(second.recordedAt?.getTime() ?? 0);
    }
  });

  it('come only from people who have signed in, after they were added and before they left', () => {
    for (const event of history) {
      const who = everyone[indexOf(event.userId)];
      const when = event.recordedAt?.getTime() ?? 0;
      expect(who.externalId).not.toBeNull();
      expect(when).toBeGreaterThan(who.createdAt?.getTime() ?? 0);
      expect(when).toBeLessThan(who.deactivatedAt?.getTime() ?? TODAY.getTime());
    }
    expect(history.some((e) => everyone[indexOf(e.userId)].status === 'deactivated')).toBe(true);
  });

  it('were all given by the learner, on a named version of the notice', () => {
    expect(history.filter((e) => e.actorId !== undefined && e.actorId !== null)).toEqual([]);
    expect(new Set(history.map((e) => e.noticeVersion))).toEqual(new Set(['sample-1']));
  });
});
