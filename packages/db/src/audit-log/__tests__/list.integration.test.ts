import { count, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { pageOf, seedEvent, walk } from '../../__tests__/audit-log.js';
import { openTestDb, seedOrganisation, type OpenTestDb } from '../../__tests__/test-db.js';
import { recordAudit } from '../../audit.js';
import * as schema from '../../schema.js';

let t: OpenTestDb;
beforeAll(async () => {
  t = await openTestDb();
});
afterAll(() => t.close());

const at = (minute: number, micros = 0) =>
  `2026-12-01T10:${String(minute).padStart(2, '0')}:00.${String(micros).padStart(6, '0')}Z`;

describe('the audit log, newest first', () => {
  it('answers the newest change first, with its time to the microsecond', async () => {
    const org = await seedOrganisation(t.db);
    const older = await seedEvent(t.db, org, { at: at(1) });
    const newer = await seedEvent(t.db, org, { at: at(2, 7) });
    const page = await pageOf(t.db, org);
    expect(page.events.map((event) => event.id)).toEqual([newer, older]);
    expect(page.events[0].at).toBe('2026-12-01T10:02:00.000007Z');
    expect(page.next).toBeNull();
  });

  it('pages through rows a microsecond apart and rows of one transaction, none twice or lost', async () => {
    const org = await seedOrganisation(t.db);
    const ids = [
      await seedEvent(t.db, org, { at: at(5, 1) }),
      await seedEvent(t.db, org, { at: at(5, 2) }),
      await seedEvent(t.db, org, { at: at(5, 3) }),
    ];
    await t.db.transaction(async (tx) => {
      for (let i = 0; i < 4; i++) {
        await recordAudit(
          tx,
          { organisationId: org, id: null, requestId: null },
          { action: 'group.created', targetId: crypto.randomUUID(), details: {} },
        );
      }
    });
    const everything = (await pageOf(t.db, org)).events.map((event) => event.id);
    expect(everything).toHaveLength(7);
    expect(everything.slice(-3)).toEqual([...ids].reverse());
    expect(await walk(t.db, org, {}, 1)).toEqual(everything);
    expect(await walk(t.db, org, {}, 2)).toEqual(everything);
  });

  it('keeps later pages where they were when a change lands between two pages', async () => {
    const org = await seedOrganisation(t.db);
    for (let minute = 10; minute < 15; minute++) {
      await seedEvent(t.db, org, { at: at(minute) });
    }
    const first = await pageOf(t.db, org, { limit: 2 });
    await seedEvent(t.db, org);
    const second = await pageOf(t.db, org, { limit: 2, after: first.next ?? undefined });
    expect(second.events.map((event) => event.at)).toEqual([at(12), at(11)]);
  });

  it('writes nothing when read', async () => {
    const org = await seedOrganisation(t.db);
    await seedEvent(t.db, org);
    const rows = async () => (await t.db.select({ n: count() }).from(schema.auditEvents))[0].n;
    const before = await rows();
    await pageOf(t.db, org);
    expect(await rows()).toBe(before);
  });
});

describe('one organisation at a time', () => {
  it("never lists another organisation's rows, whatever the filter", async () => {
    const mine = await seedOrganisation(t.db);
    const theirs = await seedOrganisation(t.db);
    const actorId = crypto.randomUUID();
    const targetId = crypto.randomUUID();
    await seedEvent(t.db, theirs, { actorId, targetId, action: 'role.given' });
    const own = await seedEvent(t.db, mine);
    expect((await pageOf(t.db, mine)).events.map((event) => event.id)).toEqual([own]);
    for (const filter of [
      { actorId },
      { subject: { type: 'person', id: targetId } },
      { actions: ['role.given'] },
      { actions: ['role.given', 'role.removed'] },
    ]) {
      expect((await pageOf(t.db, mine, filter)).events).toEqual([]);
    }
  });
});

describe('filters', () => {
  let org: string;
  const actor = crypto.randomUUID();
  const subject = crypto.randomUUID();
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    org = await seedOrganisation(t.db);
    ids.byActor = await seedEvent(t.db, org, { at: at(1), actorId: actor, action: 'role.given' });
    ids.bySync = await seedEvent(t.db, org, { at: at(2), actorType: 'scim_token' });
    ids.onSubject = await seedEvent(t.db, org, {
      at: at(3),
      targetType: 'group',
      targetId: subject,
      action: 'group.updated',
    });
    ids.sameIdOtherType = await seedEvent(t.db, org, { at: at(4), targetId: subject });
    ids.removed = await seedEvent(t.db, org, { at: at(5), actorId: actor, action: 'role.removed' });
  });

  const found = async (filter: Parameters<typeof pageOf>[2]) =>
    (await pageOf(t.db, org, filter)).events.map((event) => event.id);

  it('by who did it', async () => {
    expect(await found({ actorId: actor })).toEqual([ids.removed, ids.byActor]);
    expect(await found({ actorType: 'scim_token' })).toEqual([ids.bySync]);
    expect(await found({ actorType: 'scim_token', actorId: actor })).toEqual([]);
  });

  it('by what it was done to, type and id together', async () => {
    expect(await found({ subject: { type: 'group', id: subject } })).toEqual([ids.onSubject]);
    expect(await found({ subject: { type: 'person', id: subject } })).toEqual([
      ids.sameIdOtherType,
    ]);
  });

  it('by one action or several', async () => {
    expect(await found({ actions: ['role.given'] })).toEqual([ids.byActor]);
    expect(await found({ actions: ['role.given', 'role.given'] })).toEqual([ids.byActor]);
    expect(await found({ actions: ['role.given', 'group.updated', 'role.removed'] })).toEqual([
      ids.removed,
      ids.onSubject,
      ids.byActor,
    ]);
    expect(
      await found({ actions: ['role.given', 'role.removed'], actorType: 'scim_token' }),
    ).toEqual([]);
  });

  it('by time, from inclusive and to exclusive, to the microsecond', async () => {
    expect(await found({ from: at(2), to: at(4) })).toEqual([ids.onSubject, ids.bySync]);
    expect(await found({ from: '2026-12-01T10:02:00.000001Z' })).toEqual([
      ids.removed,
      ids.sameIdOtherType,
      ids.onSubject,
    ]);
    expect(await found({ to: '2026-12-01T10:01:00.000001Z' })).toEqual([ids.byActor]);
    expect(await found({ from: '2026-12-01T15:32:00+05:30', to: at(3) })).toEqual([ids.bySync]);
  });

  it('pages through several actions with every other filter kept on each page', async () => {
    const all = await found({ actions: ['role.given', 'role.removed'], actorId: actor });
    expect(all).toEqual([ids.removed, ids.byActor]);
    expect(
      await walk(t.db, org, { actions: ['role.given', 'role.removed'], actorId: actor }, 1),
    ).toEqual(all);
    expect(
      await walk(t.db, org, { actions: ['role.removed', 'role.given'], from: at(2) }, 1),
    ).toEqual([ids.removed]);
  });
});

describe('details', () => {
  it('answers only the names its action records, whatever else is stored', async () => {
    const org = await seedOrganisation(t.db);
    await seedEvent(t.db, org, {
      action: 'person.updated',
      details: { changed: ['displayName', 'email'], email: 'ada@example.test', before: 'Ada' },
    });
    const [event] = (await pageOf(t.db, org)).events;
    expect(event.details).toEqual({ changed: ['displayName', 'email'] });
  });

  it.each([
    ['a field name it does not know', 'person.updated', { changed: ['password'] }],
    ['a list that is not one', 'person.updated', { changed: 'displayName' }],
    ['a role that is not a role name', 'role.given', { role: 'ada@example.test' }],
    ['a status it does not record', 'person.reactivated', { status: 'deactivated' }],
    ['something that is not an object', 'role.given', ['admin']],
  ])('answers no details for %s', async (_what, action, details) => {
    const org = await seedOrganisation(t.db);
    await t.db.execute(sql`
      insert into audit_events (organisation_id, actor_id, action, target_type, target_id, details)
      values (${org}, null, ${action}, 'person', ${crypto.randomUUID()}, ${JSON.stringify(details)}::jsonb)`);
    const [event] = (await pageOf(t.db, org)).events;
    expect(event.details).toEqual({});
  });

  it('keeps older role-only mapping events readable and discards unrelated fields', async () => {
    const org = await seedOrganisation(t.db);
    await seedEvent(t.db, org, {
      action: 'group_role_mapping.updated',
      details: { role: 'admin', email: 'a@example.test' },
    });
    const [event] = (await pageOf(t.db, org)).events;
    expect(event.details).toEqual({ role: 'admin' });
  });

  it('lists an action this version does not know, with no details', async () => {
    const org = await seedOrganisation(t.db);
    await seedEvent(t.db, org, { action: 'unit.renamed', details: { name: 'Sales' } });
    const [event] = (await pageOf(t.db, org)).events;
    expect(event).toMatchObject({ action: 'unit.renamed', details: {} });
  });

  it('answers the role and status names the writers record, and the request id', async () => {
    const org = await seedOrganisation(t.db);
    await seedEvent(t.db, org, {
      action: 'role.given',
      details: { role: 'admin' },
      requestId: 'r1',
    });
    const [event] = (await pageOf(t.db, org)).events;
    expect(event).toMatchObject({ details: { role: 'admin' }, requestId: 'r1' });
  });
});
