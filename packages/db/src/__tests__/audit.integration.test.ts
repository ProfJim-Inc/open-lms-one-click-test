import { eq, sql } from 'drizzle-orm';
import { getTableConfig } from 'drizzle-orm/pg-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { openTestDb, reasonOf, seedOrganisation, seedPerson, type OpenTestDb } from './test-db.js';
import {
  recordAudit,
  RECORDED_ACTIONS,
  storedDetails,
  type AuditActor,
  type AuditEvent,
} from '../audit.js';
import { KEEPS_NAME } from '../audit-log/kept-names.js';
import * as schema from '../schema.js';

const { auditEvents, organisations, users } = schema;
const IDS = [
  'groupId',
  'courseId',
  'mappingId',
  'unitId',
  'orgUnitId',
  'previousOrgUnitId',
  'ruleId',
  'assignmentId',
  'videoId',
  'itemId',
];
const MODULE_COUNTS = [
  'modulesAdded',
  'modulesChanged',
  'modulesRemoved',
  'itemsAdded',
  'itemsChanged',
  'itemsRemoved',
];

let t: OpenTestDb;
let org: string;
let actor: AuditActor;
let target: string;

beforeAll(async () => {
  t = await openTestDb();
  org = await seedOrganisation(t.db);
  actor = { id: await seedPerson(t.db, org), organisationId: org, requestId: 'req-1' };
  target = await seedPerson(t.db, org);
});

afterAll(async () => {
  await t.close();
});

const record = (event: AuditEvent, by: AuditActor = actor) =>
  t.db.transaction((tx) => recordAudit(tx, by, event));
const eventsAbout = (targetId: string) =>
  t.db.select().from(auditEvents).where(eq(auditEvents.targetId, targetId));

describe('recordAudit', () => {
  it('writes who did what to whom, in which organisation and request, and when', async () => {
    const person = await seedPerson(t.db, org);

    await record({ action: 'role.given', targetId: person, details: { role: 'author' } });

    const [event] = await eventsAbout(person);
    expect(event).toMatchObject({
      organisationId: org,
      actorType: 'person',
      actorId: actor.id,
      action: 'role.given',
      targetType: 'person',
      targetId: person,
      details: { role: 'author' },
      requestId: 'req-1',
    });
    expect(Date.now() - event.createdAt.getTime()).toBeLessThan(60_000);
  });

  it('records the system as an empty actor and request', async () => {
    const person = await seedPerson(t.db, org);
    const system: AuditActor = { id: null, organisationId: org, requestId: null };

    await record({ action: 'person.deactivated', targetId: person, details: {} }, system);

    expect(await eventsAbout(person)).toMatchObject([{ actorId: null, requestId: null }]);
  });

  it('keeps only the details named for the action', async () => {
    const person = await seedPerson(t.db, org);
    const sloppy = { changed: ['email'], email: 'ada@example.test', token: 'secret' };

    await record({ action: 'person.updated', targetId: person, details: sloppy } as AuditEvent);

    expect((await eventsAbout(person))[0].details).toEqual({ changed: ['email'] });
  });

  it('keeps setup field names and drops their values', async () => {
    const details = { changed: ['name', 'signIn'], name: 'Private', signIn: 'company' };
    await record({ action: 'organisation.setup_completed', targetId: org, details } as AuditEvent);
    expect((await eventsAbout(org))[0].details).toEqual({ changed: ['name', 'signIn'] });
  });

  it.each([
    [
      'an organisation name as a changed field',
      { action: 'organisation.setup_completed', details: { changed: ['Private'] } },
    ],
    [
      'an email as a mapping id',
      {
        action: 'role.given',
        details: { role: 'admin', mappingId: 'a@b.test' },
      },
    ],
    [
      'an email as the unit of a role',
      { action: 'unit.role_given', details: { role: 'manager', unitId: 'a@b.test' } },
    ],
    [
      'an email as a unit',
      {
        action: 'group_role_mapping.created',
        details: { groupPath: '/IT', role: 'admin', orgUnitId: 'a@b.test' },
      },
    ],
    [
      'an email as a group path',
      {
        action: 'group_role_mapping.deleted',
        details: { groupPath: 'a@b.test', role: 'admin', orgUnitId: 'organisation' },
      },
    ],
    ['an email as a role', { action: 'role.given', details: { role: 'ada@example.test' } }],
    ['a value as a changed field', { action: 'person.updated', details: { changed: ['Ada L'] } }],
    [
      'a value as a learner field',
      {
        action: 'context_policy.updated',
        details: { allowedFields: ['a@b.test'], previousAllowedFields: [] },
      },
    ],
    ['a unit by its name', { action: 'unit.member_added', details: { unitId: 'Sales' } }],
    ['a name as a count', { action: 'person.imported', details: { added: 'Ada', existing: '0' } }],
    ['a made-up status', { action: 'person.reactivated', details: { status: 'a@b.test' } }],
  ])('refuses %s', async (_what, event) => {
    const person = await seedPerson(t.db, org);

    const reason = await reasonOf(record({ ...event, targetId: person } as AuditEvent));

    expect(reason).toMatch(/audit/i);
    expect(reason).not.toContain('@');
    expect(await eventsAbout(person)).toEqual([]);
  });

  it('keeps a name only when a course, a learning path, a unit or a group is deleted', () => {
    const name = 'Ada Lovelace';
    const role = 'manager';
    const zeros = ['added', 'existing', 'people', 'members', ...MODULE_COUNTS].map((key) => [
      key,
      '0',
    ]);
    // Everything any record can hold at once, so no action is left out for a missing detail.
    const everything = {
      ...Object.fromEntries(zeros),
      ...{ name, title: name, displayName: name, email: name, groupName: name },
      ...{ role, previousRole: role, groupPath: '/IT', previousGroupPath: '/IT' },
      ...Object.fromEntries(IDS.map((key) => [key, target])),
      ...{ changed: [], allowedFields: [], previousAllowedFields: [] },
      ...{ kind: 'group', due: 'none', status: 'invited', reason: 'codec', provider: 'hubspot' },
      ...{ keptBy: 'rule', version: '1', scormVersion: '1.2', contentType: 'video/mp4' },
    };
    const holding = RECORDED_ACTIONS.filter((action) =>
      JSON.stringify(storedDetails(action, everything)).includes(name),
    );
    expect(holding.sort()).toEqual([...KEEPS_NAME].map((type) => `${type}.deleted`).sort());
    expect(storedDetails('unit.role_given', everything)).not.toEqual({});
  });

  it.each(['person.removed', 'person.updated', 'group.members_added'])(
    'drops the name of a person a caller passes with %s',
    async (action) => {
      const person = await seedPerson(t.db, org);
      const details = { changed: [], name: 'Ada Lovelace' };
      await record({ action, targetId: person, details } as unknown as AuditEvent);
      expect(JSON.stringify(await eventsAbout(person))).not.toContain('Ada');
    },
  );

  it('cuts a deleted name to the length a name can have, and refuses none at all', async () => {
    const deleted = (name: string) => {
      const targetId = crypto.randomUUID();
      return { targetId, saved: record({ action: 'unit.deleted', targetId, details: { name } }) };
    };
    const long = deleted('\u{1F4DA}'.repeat(201));
    await long.saved;
    expect(await eventsAbout(long.targetId)).toMatchObject([
      { details: { name: '\u{1F4DA}'.repeat(200) } },
    ]);
    expect(await reasonOf(deleted('').saved)).toMatch(/audit/i);
  });

  it('undoes the change when its record cannot be written', async () => {
    const person = await seedPerson(t.db, org, { displayName: 'Before' });
    const elsewhere: AuditActor = { ...actor, organisationId: crypto.randomUUID() };

    const failed = t.db.transaction(async (tx) => {
      await tx.update(users).set({ displayName: 'After' }).where(eq(users.id, person));
      await recordAudit(tx, elsewhere, {
        action: 'person.updated',
        targetId: person,
        details: { changed: ['displayName'] },
      });
    });

    await expect(failed).rejects.toThrow();
    const [row] = await t.db.select().from(users).where(eq(users.id, person));
    expect(row.displayName).toBe('Before');
  });
});

describe('an audit record', () => {
  const written = async () => {
    await record({ action: 'person.created', targetId: target, details: {} });
    const [event] = await eventsAbout(target);
    return event.id;
  };

  it('cannot be changed', async () => {
    const id = await written();
    const change = t.db.update(auditEvents).set({ action: 'x' }).where(eq(auditEvents.id, id));
    expect(await reasonOf(change)).toContain('append-only');
  });

  it('cannot be removed', async () => {
    const id = await written();
    const removal = t.db.delete(auditEvents).where(eq(auditEvents.id, id));
    expect(await reasonOf(removal)).toContain('append-only');
    expect(await t.db.select().from(auditEvents).where(eq(auditEvents.id, id))).toHaveLength(1);
  });

  it('cannot be emptied out with the table', async () => {
    await written();
    expect(await reasonOf(t.db.execute(sql`truncate audit_events`))).toContain('append-only');
  });

  it('stays when the person it is about is removed', async () => {
    const person = await seedPerson(t.db, org);
    await record({ action: 'person.created', targetId: person, details: {} });

    await t.db.delete(users).where(eq(users.id, person));

    expect(await eventsAbout(person)).toHaveLength(1);
  });

  it('goes only when its whole organisation is removed', async () => {
    const doomed = await seedOrganisation(t.db);
    const person = await seedPerson(t.db, doomed);
    const by: AuditActor = { id: null, organisationId: doomed, requestId: null };
    await record({ action: 'person.created', targetId: person, details: {} }, by);

    await t.db.delete(organisations).where(eq(organisations.id, doomed));

    expect(await eventsAbout(person)).toEqual([]);
  });
});

describe('the audit table', () => {
  const indexes = getTableConfig(auditEvents).indexes.map((index) => ({
    name: index.config.name,
    columns: index.config.columns.map((column) => ('name' in column ? column.name : 'sql')),
  }));

  it('is indexed for newest first inside one organisation', () => {
    expect(indexes).toContainEqual({
      name: 'audit_events_org_newest',
      columns: ['organisation_id', 'created_at', 'id'],
    });
  });

  it('is indexed for everything about one target, newest first', () => {
    expect(indexes).toContainEqual({
      name: 'audit_events_org_target',
      columns: ['organisation_id', 'target_type', 'target_id', 'created_at', 'id'],
    });
  });

  describe('with thousands of records', () => {
    const planOf = async (query: ReturnType<typeof sql>) =>
      JSON.stringify((await t.db.execute(sql`explain ${query}`)).rows);

    beforeAll(async () => {
      await t.db.execute(
        sql`insert into audit_events (organisation_id, action, target_type, target_id, created_at)
            select ${org}, 'person.updated', 'person',
              case when g % 100 = 0 then ${target}::uuid else gen_random_uuid() end,
              now() - g * interval '1 second'
            from generate_series(1, 5000) g`,
      );
      await t.db.execute(sql`analyze audit_events`);
    });

    it('reads the newest of an organisation in index order, without sorting', async () => {
      const plan = await planOf(
        sql`select * from audit_events where organisation_id = ${org}
            order by created_at desc, id desc limit 50`,
      );
      expect(plan).toContain('audit_events_org_newest');
      expect(plan).not.toContain('Sort');
    });

    it('reads everything about one target in index order, without sorting', async () => {
      const plan = await planOf(
        sql`select * from audit_events
            where organisation_id = ${org} and target_type = 'person' and target_id = ${target}
            order by created_at desc, id desc limit 50`,
      );
      expect(plan).toContain('audit_events_org_target');
      expect(plan).not.toContain('Sort');
    });
  });
});
