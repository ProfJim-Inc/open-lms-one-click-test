import { randomUUID } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { launchCmi5, seedCmi5Package, textDocument } from '../../../__tests__/cmi5-seeds.js';
import {
  deactivate,
  seedCourse,
  seedEnrolment,
  stored,
  unnamed,
} from '../../../__tests__/course-seeds.js';
import { startedAgo } from '../../../__tests__/scorm-seeds.js';
import { openTestDb, seedOrganisation, type OpenTestDb } from '../../../__tests__/test-db.js';
import * as schema from '../../../schema.js';
import { setPublished } from '../../authoring.js';
import { deleteCourse } from '../../delete.js';
import { removeEnrolment } from '../../enrolments.js';
import {
  deleteXapiDocument,
  findXapiDocument,
  listXapiDocumentIds,
  MAX_XAPI_DOCUMENTS,
  saveXapiDocument,
} from '../documents.js';
import { changeCmi5Session, findCmi5File, findCmi5Session } from '../session.js';
import {
  findXapiStatements,
  hasRoomForXapiStatements,
  MAX_XAPI_STATEMENTS,
} from '../statements.js';

const { auditEvents, cmi5Packages, cmi5Registrations, xapiDocuments, xapiStatements } = schema;
const UNSET = { kind: null, contentUrl: null, completionRule: null, published: false };

let t: OpenTestDb;
let org: string;
beforeAll(async () => {
  t = await openTestDb();
  org = await seedOrganisation(t.db);
});
afterAll(() => t.close());

/** Someone enrolled in a published cmi5 course. */
async function enrolled() {
  const enrolment = await seedEnrolment(t.db, org, UNSET);
  const first = await seedCmi5Package(t.db, org, enrolment.courseId);
  await setPublished(t.db, unnamed(org), enrolment.courseId, true);
  return { ...enrolment, first };
}

const newStatement = (id: string = randomUUID()) => ({
  id,
  statement: { id, text: 'a NUL \u0000 stays' },
  storedAt: new Date(),
});

describe('adding a cmi5 package', () => {
  it('makes the course a cmi5 course, counts versions, and is on record', async () => {
    const courseId = await seedCourse(t.db, org, UNSET);
    expect((await seedCmi5Package(t.db, org, courseId)).version).toBe(1);
    expect((await seedCmi5Package(t.db, org, courseId)).version).toBe(2);
    expect(await stored.course(t.db, courseId)).toMatchObject({
      kind: 'cmi5',
      contentUrl: null,
      completionRule: 'content_reports',
    });
    const events = await t.db.select().from(auditEvents).where(eq(auditEvents.targetId, courseId));
    expect(events.map((e) => [e.action, e.details])).toContainEqual([
      'course.cmi5_package_added',
      { version: '2' },
    ]);
  });

  it('goes with its course', async () => {
    const courseId = await seedCourse(t.db, org, UNSET);
    await seedCmi5Package(t.db, org, courseId);
    expect(await deleteCourse(t.db, unnamed(org), courseId)).toBe('deleted');
    const left = await t.db.select().from(cmi5Packages).where(eq(cmi5Packages.courseId, courseId));
    expect(left).toEqual([]);
  });
});

describe('launching a cmi5 course', () => {
  it('keeps one registration for an attempt, on the package it began with', async () => {
    const at = await enrolled();
    const first = await launchCmi5(t.db, at);
    await seedCmi5Package(t.db, org, at.courseId);
    const second = await launchCmi5(t.db, at);
    expect(second).toMatchObject({
      registrationId: first.registrationId,
      attemptId: first.attemptId,
      packageId: at.first.id,
    });
    expect((await findCmi5Session(t.db, second.grantId))?.record).toMatchObject({ launches: 2 });
  });

  it('starts a new attempt on the newest package', async () => {
    const at = await enrolled();
    const newest = await seedCmi5Package(t.db, org, at.courseId);
    expect((await launchCmi5(t.db, at)).packageId).toBe(newest.id);
  });

  it('leaves the newest launch data for the content to read', async () => {
    const at = await enrolled();
    await launchCmi5(t.db, at);
    const { registrationId, grantId } = await launchCmi5(t.db, at);
    const owner = { userId: at.userId, registrationId };
    const found = await findXapiDocument(t.db, owner, 'LMS.LaunchData');
    expect(new TextDecoder().decode(found?.content)).toBe(grantId);
  });

  it('leaves nothing behind when a step of it fails', async () => {
    const at = await enrolled();
    await expect(launchCmi5(t.db, at, { fail: true })).rejects.toThrow('a later step failed');
    expect(await stored.attemptsOf(t.db, at.id)).toEqual([]);
    const left = await t.db
      .select()
      .from(cmi5Registrations)
      .where(eq(cmi5Registrations.packageId, at.first.id));
    expect(left).toEqual([]);
  });
});

describe('a request of the content', () => {
  it('stores the record, the grant, the statements and the result together', async () => {
    const at = await enrolled();
    const launched = await launchCmi5(t.db, at);
    await startedAgo(t.db, launched.attemptId, 100);
    const one = newStatement();
    const answer = await changeCmi5Session(t.db, launched.grantId, async () => ({
      answer: 'done',
      changes: {
        record: { step: 1 },
        grant: { used: true },
        statements: [one],
        result: { completed: true, progress: null, totalTimeSeconds: 40 },
      },
    }));
    expect(answer).toBe('done');
    expect(await findCmi5Session(t.db, launched.grantId)).toMatchObject({
      launchId: launched.launchId,
      record: { step: 1 },
      grant: { used: true },
      refusal: undefined,
    });
    expect(await findXapiStatements(t.db, org, [one.id])).toEqual([
      { id: one.id, registrationId: launched.registrationId, statement: one.statement },
    ]);
    const attempt = await stored.attempt(t.db, launched.attemptId);
    expect(attempt).toMatchObject({ progress: 1, timeSpentSeconds: 40 });
    expect((await stored.enrolment(t.db, at.id)).completedAt).toEqual(attempt.completedAt);
  });

  it('stores nothing when a part of it fails', async () => {
    const at = await enrolled();
    const { grantId } = await launchCmi5(t.db, at);
    const one = newStatement();
    const twice = changeCmi5Session(t.db, grantId, async () => ({
      answer: null,
      changes: { record: { step: 1 }, statements: [one, one] },
    }));
    await expect(twice).rejects.toThrow();
    expect((await findCmi5Session(t.db, grantId))?.record).toMatchObject({ launches: 1 });
    expect(await findXapiStatements(t.db, org, [one.id])).toEqual([]);
  });

  it('never takes completion or time back', async () => {
    const at = await enrolled();
    const { grantId, attemptId } = await launchCmi5(t.db, at);
    await startedAgo(t.db, attemptId, 100);
    const report = (completed: boolean, totalTimeSeconds: number) =>
      changeCmi5Session(t.db, grantId, async () => ({
        answer: null,
        changes: { result: { completed, progress: 0.2, totalTimeSeconds } },
      }));
    await report(true, 50);
    const done = await stored.attempt(t.db, attemptId);
    await report(false, 10);
    expect(await stored.attempt(t.db, attemptId)).toMatchObject({
      progress: 1,
      timeSpentSeconds: 50,
      completedAt: done.completedAt,
    });
    await report(true, 1e9);
    expect((await stored.attempt(t.db, attemptId)).timeSpentSeconds).toBeLessThan(1000);
  });

  it('meets no session for a grant nobody has', async () => {
    const seen = await changeCmi5Session(t.db, 'nobody', async (session) => ({ answer: session }));
    expect(seen).toBeUndefined();
  });

  it('sees at once that its owner may not go on', async () => {
    const [left, off, gone] = [await enrolled(), await enrolled(), await enrolled()];
    const launches = [];
    for (const at of [left, off, gone]) {
      launches.push(await launchCmi5(t.db, at));
    }
    await removeEnrolment(t.db, {
      organisationId: org,
      userId: left.userId,
      courseId: left.courseId,
    });
    await setPublished(t.db, unnamed(org), off.courseId, false);
    await deactivate(t.db, gone.userId);
    const refusals = [];
    for (const { grantId, tokenHash } of launches) {
      refusals.push((await findCmi5Session(t.db, grantId))?.refusal);
      expect(await findCmi5File(t.db, { tokenHash }, 'index.html')).toBeUndefined();
    }
    expect(refusals).toEqual(['not_enrolled', 'not_published', 'deactivated']);
  });
});

describe('the files of a launch', () => {
  it('are found by name in its own package until the address runs out', async () => {
    const at = await enrolled();
    const { tokenHash } = await launchCmi5(t.db, at);
    expect(await findCmi5File(t.db, { tokenHash }, 'index.html')).toEqual({
      storageKey: `cmi5/${at.courseId}/Index.html`,
      size: 10,
      contentType: 'text/html',
    });
    expect(await findCmi5File(t.db, { tokenHash }, 'other.html')).toBeUndefined();
    const own = { tokenHash, packageId: at.first.id };
    expect(await findCmi5File(t.db, own, 'index.html')).toBeDefined();
    const other = { tokenHash, packageId: randomUUID() };
    expect(await findCmi5File(t.db, other, 'index.html')).toBeUndefined();
    const late = await launchCmi5(t.db, at, { validForSeconds: -1 });
    expect(await findCmi5File(t.db, late, 'index.html')).toBeUndefined();
  });
});

describe('documents', () => {
  it('are kept apart by registration and person, replaced by name, and deleted by name', async () => {
    const at = await enrolled();
    const { registrationId } = await launchCmi5(t.db, at);
    const state = { userId: at.userId, registrationId };
    const profile = { userId: at.userId, registrationId: null };
    await t.db.transaction(async (tx) => {
      await saveXapiDocument(tx, state, 'bookmark', textDocument('page 1'));
      await saveXapiDocument(tx, state, 'bookmark', textDocument('page 2'));
      await saveXapiDocument(tx, profile, 'bookmark', textDocument('profile 1'));
      await saveXapiDocument(tx, profile, 'bookmark', textDocument('profile 2'));
    });
    const textOf = async (owner: typeof state | typeof profile) =>
      new TextDecoder().decode((await findXapiDocument(t.db, owner, 'bookmark'))?.content);
    expect([await textOf(state), await textOf(profile)]).toEqual(['page 2', 'profile 2']);
    expect(await listXapiDocumentIds(t.db, state)).toEqual(['LMS.LaunchData', 'bookmark']);
    expect(await listXapiDocumentIds(t.db, profile)).toEqual(['bookmark']);
    await t.db.transaction((tx) => deleteXapiDocument(tx, state, 'bookmark'));
    expect(await listXapiDocumentIds(t.db, state)).toEqual(['LMS.LaunchData']);
    expect(await textOf(profile)).toBe('profile 2');
  });

  it('are limited in size, all of them together', async () => {
    const at = await enrolled();
    const owner = { userId: at.userId, registrationId: null };
    const save = (id: string, text: string) =>
      t.db.transaction((tx) => saveXapiDocument(tx, owner, id, textDocument(text), 10));
    expect(await save('a', 'x'.repeat(6))).toBe('saved');
    expect(await save('b', 'x'.repeat(5))).toBe('full');
    expect(await save('a', 'x'.repeat(10))).toBe('saved');
    expect(await save('a', 'x'.repeat(11))).toBe('full');
  });

  it('are limited in number, and one that is there can still be changed', async () => {
    const at = await enrolled();
    const { registrationId } = await launchCmi5(t.db, at);
    const owner = { userId: at.userId, registrationId };
    await t.db.insert(xapiDocuments).values(
      Array.from({ length: MAX_XAPI_DOCUMENTS - 1 }, (_, n) => ({
        ...owner,
        documentId: `d${n}`,
        ...textDocument('x'),
      })),
    );
    const save = (id: string) =>
      t.db.transaction((tx) => saveXapiDocument(tx, owner, id, textDocument('y')));
    expect(await save('one-more')).toBe('full');
    expect(await save('d0')).toBe('saved');
  });
});

describe('the statements of an attempt', () => {
  const some = (howMany: number) => Array.from({ length: howMany }, () => newStatement());
  const hasRoom = (registrationId: string, added: number, maxBytes = Infinity) =>
    t.db.transaction((tx) => hasRoomForXapiStatements(tx, registrationId, some(added), maxBytes));

  it('have room up to a number, for that attempt alone', async () => {
    const { registrationId } = await launchCmi5(t.db, await enrolled());
    const other = await launchCmi5(t.db, await enrolled());
    // The launch itself is one, so there is room for two more.
    await t.db.execute(sql`insert into xapi_statements
      (organisation_id, id, registration_id, statement, stored_at)
      select ${org}, gen_random_uuid(), ${registrationId}, '{}', now()
      from generate_series(1, ${MAX_XAPI_STATEMENTS - 3}::int)`);
    const answers = [2, 3, 0].map((added) => hasRoom(registrationId, added));
    expect(await Promise.all(answers)).toEqual([true, false, true]);
    expect(await hasRoom(other.registrationId, 3)).toBe(true);
  });

  it('have room up to a size, counted with what is there', async () => {
    const { registrationId } = await launchCmi5(t.db, await enrolled());
    const sizeOf = async () => {
      const [{ bytes }] = await t.db
        .select({ bytes: sql<number>`sum(pg_column_size(statement))::int` })
        .from(xapiStatements)
        .where(eq(xapiStatements.registrationId, registrationId));
      return bytes;
    };
    const before = await sizeOf();
    const one = Buffer.byteLength(JSON.stringify(newStatement().statement)) + 4;
    expect(await hasRoom(registrationId, 2, before + 2 * one)).toBe(true);
    expect(await hasRoom(registrationId, 2, before + 2 * one - 1)).toBe(false);
    await t.db
      .insert(xapiStatements)
      .values(some(2).map((statement) => ({ ...statement, organisationId: org, registrationId })));
    expect(await sizeOf()).toBeLessThanOrEqual(before + 2 * one);
  });
});

it('removes what a person did in xAPI together with the person', async () => {
  const at = await enrolled();
  const { registrationId } = await launchCmi5(t.db, at);
  await t.db.delete(schema.users).where(eq(schema.users.id, at.userId));
  const statements = await t.db
    .select()
    .from(xapiStatements)
    .where(eq(xapiStatements.registrationId, registrationId));
  const documents = await t.db
    .select()
    .from(xapiDocuments)
    .where(eq(xapiDocuments.userId, at.userId));
  expect([statements, documents]).toEqual([[], []]);
});
