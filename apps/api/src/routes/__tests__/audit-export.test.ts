import express from 'express';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AUDIT_LIMITS, ErrorBody } from '@open-lms/contracts';
import { schema, type Database } from '@open-lms/db';
import {
  openTestDb,
  seedCourse,
  seedEvent,
  seedOrganisation,
  type OpenTestDb,
} from '@open-lms/db/testing';
import { type Principal } from '../../auth/principal.js';
import { errorHandler } from '../../http/error-handler.js';
import { assignRequestId, type LogEntry } from '../../http/request-context.js';
import { createApi } from '../../http/route.js';
import { seedPrincipal, seedSignedIn } from '../../__tests__/people.js';
import { signedInAs } from '../../__tests__/test-app.js';
import { registerAuditEventRoutes } from '../audit-events.js';

const HEADER =
  '\ufeff"Time (UTC)","Who","Who type","Who id","Action","What","What type","What id","Details","Request id","Course or group"';

let t: OpenTestDb;
let org: string;
let admin: Principal;
beforeAll(async () => {
  t = await openTestDb();
  org = await seedOrganisation(t.db);
  admin = await seedPrincipal(t, org, 'admin');
});
afterAll(() => t.close());

function appFor(principal: Principal, db: Database = t.db) {
  const logged: LogEntry[] = [];
  const app = express();
  app.use(assignRequestId);
  const log = (entry: LogEntry) => void logged.push(entry);
  registerAuditEventRoutes(createApi(app, signedInAs(principal), log), () => db);
  app.use(errorHandler(() => undefined));
  return { agent: request(app), logged };
}
const linesOf = (text: string): string[] => text.trimEnd().split('\r\n');
const errorOf = (body: unknown) => ErrorBody.parse(body).error;

describe('the audit log as a CSV file', () => {
  it('is given to those who may read the log, and to nobody else', async () => {
    const statuses: Record<string, number> = {};
    for (const role of ['admin', 'it_admin', 'manager', 'author'] as const) {
      const person = await seedPrincipal(t, org, role);
      statuses[role] = (await appFor(person).agent.get('/audit-events/export')).status;
    }
    expect(statuses).toEqual({ admin: 200, it_admin: 200, manager: 403, author: 403 });
  });

  it('names who, what and the details, newest first, and never as a formula', async () => {
    const actorId = await seedSignedIn(t, org, { displayName: '=HYPERLINK("http://x")' });
    const targetId = await seedSignedIn(t, org, { displayName: 'Farid Haddad' });
    const seed = { actorId, targetId, action: 'role.given', details: { role: 'admin' } } as const;
    await seedEvent(t.db, org, { ...seed, at: '2026-12-01T10:00:00Z' });
    await seedEvent(t.db, org, { ...seed, at: '2026-12-01T11:00:00Z' });

    const res = await appFor(admin).agent.get(`/audit-events/export?actorId=${actorId}`);

    expect(res.headers).toMatchObject({
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': 'attachment; filename=audit-log.csv',
      'cache-control': 'no-store',
    });
    const [header, first, second, ...rest] = linesOf(res.text);
    expect([header, rest]).toEqual([HEADER, []]);
    expect(first).toContain(
      `"2026-12-01T11:00:00.000000Z","'=HYPERLINK(""http://x"")","person","${actorId}","role.given","Farid Haddad","person","${targetId}","role: admin",`,
    );
    expect(second).toContain('2026-12-01T10:00:00.000000Z');
  });

  it('ends with the name of the course someone was enrolled in, never as a formula', async () => {
    const actorId = await seedSignedIn(t, org);
    const details = { courseId: '' };
    for (const title of ['Fire safety', '=1+1', '+1', '-1', '@SUM(1)']) {
      details.courseId = await seedCourse(t.db, org, { title });
      await seedEvent(t.db, org, { actorId, action: 'enrolment.added', details: { ...details } });
    }
    await seedEvent(t.db, org, { actorId, action: 'role.given', details: { role: 'admin' } });

    const res = await appFor(admin).agent.get(`/audit-events/export?actorId=${actorId}`);

    const last = linesOf(res.text).map((line) => line.split(',').at(-1));
    const names = ['Course or group', 'Fire safety', "'=1+1", "'+1", "'-1", "'@SUM(1)", ''];
    expect(new Set(last)).toEqual(new Set(names.map((name) => `"${name}"`)));
  });

  it('ends with the name of the group someone was added to, never as a formula', async () => {
    const actorId = await seedSignedIn(t, org);
    const group = { organisationId: org, name: '=Wardens' };
    const [{ id: groupId }] = await t.db.insert(schema.groups).values(group).returning();
    await seedEvent(t.db, org, { actorId, action: 'group.person_added', details: { groupId } });
    const res = await appFor(admin).agent.get(`/audit-events/export?actorId=${actorId}`);
    expect(linesOf(res.text)[1]).toMatch(/,"'=Wardens"$/);
  });

  it("never holds another organisation's records", async () => {
    const theirs = await seedOrganisation(t.db);
    const actorId = crypto.randomUUID();
    await seedEvent(t.db, theirs, { actorId });
    const res = await appFor(admin).agent.get(`/audit-events/export?actorId=${actorId}`);
    expect(linesOf(res.text)).toEqual([HEADER]);
  });

  it('takes the filters of the list but no page of it', async () => {
    const { agent } = appFor(admin);
    for (const query of ['limit=5', 'cursor=x', 'action=person.exploded']) {
      const res = await agent.get(`/audit-events/export?${query}`);
      expect([res.status, errorOf(res.body).code]).toEqual([400, 'validation_failed']);
    }
  });

  it('logs who took what, without names, and writes no record', async () => {
    const actorId = await seedSignedIn(t, org, { displayName: 'Rosa Lind' });
    await seedEvent(t.db, org, { actorId, action: 'role.given' });
    await seedEvent(t.db, org, { actorId, action: 'role.given' });
    const before = (await t.db.select().from(schema.auditEvents)).length;
    const { agent, logged } = appFor(admin);
    const res = await agent.get(`/audit-events/export?action=role.given&actorId=${actorId}`);
    expect(res.text).toContain('Rosa Lind');
    expect(logged).toEqual([
      expect.objectContaining({
        msg: 'audit log exported',
        userId: admin.id,
        action: ['role.given'],
        records: 2,
        refused: false,
      }),
    ]);
    expect(JSON.stringify(logged)).not.toContain('Rosa Lind');
    expect((await t.db.select().from(schema.auditEvents)).length).toBe(before);
  });
});

describe('a file that would be too long', () => {
  const page = { events: [], next: { at: '2026-12-01T10:00:00.000000Z', id: 'x' } };
  const cancelled = Object.assign(new Error('timeout'), { cause: { code: '57014' } });
  it.each([
    ['holds too many records', () => Promise.resolve(page), String(AUDIT_LIMITS.exportRows)],
    ['takes too long to read', () => Promise.reject(cancelled), 'takes too long'],
  ])('is refused, not cut short, when it %s', async (_why, transaction, words) => {
    const { agent, logged } = appFor(admin, { transaction } as unknown as Database);
    const res = await agent.get('/audit-events/export');
    expect([res.status, errorOf(res.body).code]).toEqual([400, 'query_too_broad']);
    expect(errorOf(res.body).message).toContain(words);
    expect(logged).toEqual([
      expect.objectContaining({ msg: 'audit log exported', records: 0, refused: true }),
    ]);
  });
});
