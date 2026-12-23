import express from 'express';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  AUDIT_ACTIONS,
  AUDIT_ACTOR_TYPES,
  AUDIT_PARTY_STATUSES,
  AUDIT_SUBJECT_TYPES,
  AuditEventsPage,
  ErrorBody,
  ROLE_PERMISSIONS,
  ROLES,
} from '@open-lms/contracts';
import {
  PARTY_STATUSES,
  RECORDED_ACTIONS,
  RECORDED_TARGET_TYPES,
  schema,
  type Database,
} from '@open-lms/db';
import {
  openTestDb,
  seedEvent,
  seedOrganisation,
  seedUnit,
  type OpenTestDb,
} from '@open-lms/db/testing';
import { loadPrincipal, type Principal } from '../../auth/principal.js';
import { encodeCursor } from '../../audit-log/cursor.js';
import { errorHandler, notFound } from '../../http/error-handler.js';
import { assignRequestId, type LogEntry } from '../../http/request-context.js';
import { createApi } from '../../http/route.js';
import { seedPrincipal, seedSignedIn } from '../../__tests__/people.js';
import { signedInAs } from '../../__tests__/test-app.js';
import { registerAuditEventRoutes } from '../audit-events.js';

let t: OpenTestDb;
beforeAll(async () => {
  t = await openTestDb();
});
afterAll(() => t.close());

function auditApp(principal: Principal, db: Database = t.db) {
  const logged: LogEntry[] = [];
  const log = (entry: LogEntry) => {
    logged.push(entry);
  };
  const app = express();
  app.use(assignRequestId);
  registerAuditEventRoutes(createApi(app, signedInAs(principal), log), () => db);
  app.use(notFound);
  app.use(errorHandler(() => undefined));
  return { agent: request(app), logged };
}

const list = (principal: Principal, query: string) =>
  auditApp(principal).agent.get(`/audit-events${query}`);
const codeOf = (body: unknown) => ErrorBody.parse(body).error.code;
const pathsOf = (body: unknown) =>
  (ErrorBody.parse(body).error.details ?? []).map((detail) => detail.path);

describe('who may read the audit log', () => {
  it('lets admins and IT admins read it', async () => {
    const org = await seedOrganisation(t.db);
    for (const role of ['admin', 'it_admin'] as const) {
      const res = await list(await seedPrincipal(t, org, role), '');
      expect(res.status).toBe(200);
    }
  });

  it('refuses a manager, who may read people but not the log', async () => {
    const org = await seedOrganisation(t.db);
    const res = await list(await seedPrincipal(t, org, 'manager'), '');
    expect(res.status).toBe(403);
  });

  it('refuses someone who is an admin of one unit only', async () => {
    const org = await seedOrganisation(t.db);
    const subject = `unit-admin-${crypto.randomUUID()}`;
    const email = `${subject}@example.test`;
    const id = await seedSignedIn(t, org, { externalId: subject, email });
    const orgUnitId = await seedUnit(t.db, org);
    await t.db
      .insert(schema.roleAssignments)
      .values({ organisationId: org, userId: id, role: 'admin', orgUnitId });
    const principal = await loadPrincipal(t.db, { subject, email, emailVerified: true });
    expect((await list(principal, '')).status).toBe(403);
  });

  it('is only given with people.read, which already shows names and emails', () => {
    for (const role of ROLES) {
      if (ROLE_PERMISSIONS[role].includes('audit.read')) {
        expect(ROLE_PERMISSIONS[role]).toContain('people.read');
      }
    }
  });
});

describe('the lists the API and the writer share', () => {
  it('match, so a filter offers exactly what is recorded', () => {
    expect([...AUDIT_ACTIONS].sort()).toEqual([...RECORDED_ACTIONS].sort());
    expect([...AUDIT_SUBJECT_TYPES].sort()).toEqual([...RECORDED_TARGET_TYPES].sort());
    expect([...AUDIT_ACTOR_TYPES]).toEqual(schema.auditEvents.actorType.enumValues);
    expect([...AUDIT_PARTY_STATUSES]).toEqual([...PARTY_STATUSES]);
  });
});

describe('reading one organisation', () => {
  let org: string;
  let admin: Principal;
  const ids: string[] = [];

  beforeAll(async () => {
    org = await seedOrganisation(t.db);
    admin = await seedPrincipal(t, org, 'admin');
    for (let minute = 10; minute < 15; minute++) {
      ids.unshift(await seedEvent(t.db, org, { at: `2026-12-01T10:${minute}:00Z` }));
    }
  });

  it('answers the newest first and pages to the end with the cursors it hands out', async () => {
    const seen: string[] = [];
    let query = '?limit=2';
    for (let pages = 0; pages < 10; pages++) {
      const res = await list(admin, query);
      expect(res.status).toBe(200);
      const page = AuditEventsPage.parse(res.body);
      seen.push(...page.items.map((item) => item.id));
      if (page.nextCursor === null) {
        break;
      }
      query = `?limit=2&cursor=${page.nextCursor}`;
    }
    expect(seen).toEqual(ids);
  });

  it("never answers another organisation's rows", async () => {
    const theirs = await seedOrganisation(t.db);
    const actorId = crypto.randomUUID();
    await seedEvent(t.db, theirs, { actorId });
    const outsider = await seedPrincipal(t, theirs, 'admin');
    const res = await list(admin, `?actorId=${actorId}`);
    expect(AuditEventsPage.parse(res.body).items).toEqual([]);
    const mine = AuditEventsPage.parse((await list(outsider, '')).body).items;
    expect(mine.map((item) => item.actor?.id)).toEqual([actorId]);
  });

  it('finds what was done to one subject, by its type and id together', async () => {
    const targetId = crypto.randomUUID();
    const onGroup = await seedEvent(t.db, org, {
      action: 'group.updated',
      targetType: 'group',
      targetId,
    });
    await seedEvent(t.db, org, { action: 'group.updated', targetId });
    const res = await list(admin, `?subjectType=group&subjectId=${targetId.toUpperCase()}`);
    expect(AuditEventsPage.parse(res.body).items.map((item) => item.id)).toEqual([onGroup]);
  });

  it('takes several actions, and a plus in an offset sent as a space', async () => {
    const res = await list(
      admin,
      '?action=person.created&action=role.given&from=2026-12-01T15:41:00%2005:30',
    );
    expect(AuditEventsPage.parse(res.body).items.map((item) => item.id)).toEqual(ids.slice(0, 4));
  });

  it('answers 400 naming the filter for a misspelt one, an unknown action or a lone subject', async () => {
    const cases: [string, string][] = [
      ['?actorID=x', 'query'],
      ['?action=person.exploded', 'query.action.0'],
      [`?subjectId=${crypto.randomUUID()}`, 'query.subjectType'],
      ['?from=2026-02-30T00:00:00Z', 'query.from'],
      ['?from=2026-02-30T00:00:00Z&to=2026-12-01T00:00:00Z', 'query.from'],
      ['?from=2026-12-01T00:00:00Z&to=yesterday', 'query.to'],
      [`?actorId=${crypto.randomUUID()}&actorId=${crypto.randomUUID()}`, 'query.actorId'],
    ];
    for (const [query, path] of cases) {
      const res = await list(admin, query);
      expect([res.status, codeOf(res.body)]).toEqual([400, 'validation_failed']);
      expect(pathsOf(res.body)).toEqual([path]);
    }
  });

  it.each([
    ['junk', 'not a cursor'],
    ['not JSON', Buffer.from('{oops').toString('base64url')],
    [
      'a cursor in year 0',
      encodeCursor({ at: '0000-01-01T00:00:00.000000Z', id: crypto.randomUUID() }),
    ],
    ['month 13', encodeCursor({ at: '2026-13-01T00:00:00.000000Z', id: crypto.randomUUID() })],
    [
      'a time without microseconds',
      encodeCursor({ at: '2026-12-01T00:00:00Z', id: crypto.randomUUID() }),
    ],
    ['an id that is not one', encodeCursor({ at: '2026-12-01T00:00:00.000000Z', id: 'x' })],
    ['three parts', Buffer.from(JSON.stringify(['a', 'b', 'c'])).toString('base64url')],
  ])('answers 400, not 500, for a cursor that is %s', async (_what, cursor) => {
    const res = await list(admin, `?cursor=${encodeURIComponent(cursor)}`);
    expect([res.status, codeOf(res.body), pathsOf(res.body)]).toEqual([
      400,
      'validation_failed',
      ['query.cursor'],
    ]);
  });

  it('never answers an email stored in details, and writes no record by reading', async () => {
    await seedEvent(t.db, org, {
      action: 'person.updated',
      details: { changed: ['email'], email: 'secret@example.test' },
    });
    const before = (await t.db.select().from(schema.auditEvents)).length;
    const res = await list(admin, '?action=person.updated');
    expect(JSON.stringify(res.body)).not.toContain('secret@example.test');
    expect(AuditEventsPage.parse(res.body).items[0].details).toEqual({ changed: ['email'] });
    expect((await t.db.select().from(schema.auditEvents)).length).toBe(before);
  });

  it('logs who looked at what by ids, action names and times, never a name or an email', async () => {
    const { agent, logged } = auditApp(admin);
    const actorId = await seedSignedIn(t, org, {
      displayName: 'Asha Rao',
      email: 'asha@example.test',
    });
    const targetId = await seedSignedIn(t, org, { email: 'rahul@example.test' });
    await seedEvent(t.db, org, {
      actorId,
      targetId,
      action: 'role.given',
      details: { role: 'admin' },
    });
    const res = await agent.get(
      `/audit-events?actorId=${actorId}&action=role.given&from=2026-12-01T00:00:00Z`,
    );
    expect(JSON.stringify(res.body)).toContain('rahul@example.test');
    expect(logged).toEqual([
      expect.objectContaining({
        msg: 'audit log read',
        userId: admin.id,
        actorId,
        action: ['role.given'],
        from: '2026-12-01T00:00:00Z',
        nextPage: false,
        refused: false,
      }),
    ]);
    for (const shown of ['Asha Rao', 'asha@example.test', 'rahul@example.test', admin.email]) {
      expect(JSON.stringify(logged)).not.toContain(shown);
    }
  });
});

describe('a search that takes too long', () => {
  const cancelled = Object.assign(new Error('canceling statement due to statement timeout'), {
    cause: { code: '57014' },
  });
  const slowDb = { transaction: () => Promise.reject(cancelled) } as unknown as Database;

  it('answers 400 query_too_broad, saying how to narrow it, and logs the refusal', async () => {
    const org = await seedOrganisation(t.db);
    const admin = await seedPrincipal(t, org, 'admin');
    const { agent, logged } = auditApp(admin, slowDb);
    const res = await agent.get('/audit-events');
    expect([res.status, codeOf(res.body)]).toEqual([400, 'query_too_broad']);
    expect(ErrorBody.parse(res.body).error.message).toMatch(/narrow it down/i);
    expect(logged).toEqual([expect.objectContaining({ msg: 'audit log read', refused: true })]);
  });
});
