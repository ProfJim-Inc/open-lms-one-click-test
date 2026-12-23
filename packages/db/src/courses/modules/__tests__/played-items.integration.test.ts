import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { launchCmi5, seedCmi5Package } from '../../../__tests__/cmi5-seeds.js';
import {
  finishedAt,
  hideItem,
  type InModules,
  seedInModules,
} from '../../../__tests__/course-item-seeds.js';
import { commitCounting, launchScorm, seedScormPackage } from '../../../__tests__/scorm-seeds.js';
import { openTestDb, seedOrganisation, type OpenTestDb } from '../../../__tests__/test-db.js';
import * as schema from '../../../schema.js';
import { changeCmi5Session, findCmi5File, findCmi5Session } from '../../cmi5/session.js';
import { findScormFile, findScormSession } from '../../scorm/session.js';

const { attempts } = schema;
const DONE = { completed: true, progress: 1, totalTimeSeconds: 0 };
const PAGE = 'index.html';

let t: OpenTestDb;
let org: string;

beforeAll(async () => {
  t = await openTestDb();
  org = await seedOrganisation(t.db);
});

afterAll(async () => {
  await t.close();
});

/** A course of two items, each with a package of its own: SCORM, then the kind given. */
async function packaged(second: 'scorm' | 'cmi5') {
  const who = await seedInModules(t.db, org, [{}, {}]);
  const [a, b] = who.items;
  const first = await seedScormPackage(t.db, org, who.courseId, { target: { itemId: a } });
  const seed = second === 'scorm' ? seedScormPackage : seedCmi5Package;
  const last = await seed(t.db, org, who.courseId, { target: { itemId: b } });
  return { who, a, b, packages: [first.id, last.id] };
}

const itemOf = async (attemptId: string) =>
  (await t.db.select().from(attempts).where(eq(attempts.id, attemptId)))[0].itemId;

describe('a package that is an item', () => {
  it('plays its own newest version, not the newest of the course', async () => {
    const { who, a, b, packages } = await packaged('scorm');
    expect((await launchScorm(t.db, who, { itemId: a })).packageId).toBe(packages[0]);
    expect((await launchScorm(t.db, who, { itemId: b })).packageId).toBe(packages[1]);

    const next = await seedScormPackage(t.db, org, who.courseId, { target: { itemId: a } });
    const starting = { itemId: a, carriesOn: () => false };
    expect((await launchScorm(t.db, who, starting)).packageId).toBe(next.id);
    expect((await launchScorm(t.db, who, { itemId: b })).packageId).toBe(packages[1]);
  });

  it('keeps someone on the version they are in the middle of', async () => {
    const { who, a, packages } = await packaged('scorm');
    const open = await launchScorm(t.db, who, { itemId: a });
    await commitCounting(t.db, open.tokenHash);
    await seedScormPackage(t.db, org, who.courseId, { target: { itemId: a } });
    expect((await launchScorm(t.db, who, { itemId: a })).packageId).toBe(packages[0]);
  });

  it('finishes the course with the last of them, whatever its kind', async () => {
    const { who, a, b } = await packaged('cmi5');
    const scorm = await launchScorm(t.db, who, { itemId: a });
    expect(await itemOf(scorm.attemptId)).toBe(a);
    await commitCounting(t.db, scorm.tokenHash, {}, DONE);
    expect(await finishedAt(t.db, who.id)).toBeNull();

    const cmi5 = await launchCmi5(t.db, who, { itemId: b });
    expect(await itemOf(cmi5.attemptId)).toBe(b);
    const changes = { result: DONE };
    await changeCmi5Session(t.db, cmi5.grantId, async () => ({ answer: null, changes }));
    expect(await finishedAt(t.db, who.id)).toBeInstanceOf(Date);
  });
});

describe('a package whose item is taken out while it plays', () => {
  const seen = async (who: InModules, itemId: string, kind: 'scorm' | 'cmi5') => {
    if (kind === 'scorm') {
      const { tokenHash } = await launchScorm(t.db, who, { itemId });
      return {
        file: () => findScormFile(t.db, { tokenHash }, PAGE),
        session: async () => (await findScormSession(t.db, { tokenHash })).status,
      };
    }
    const { tokenHash, grantId } = await launchCmi5(t.db, who, { itemId });
    return {
      file: () => findCmi5File(t.db, { tokenHash }, PAGE),
      session: async () => (await findCmi5Session(t.db, grantId))?.refusal ?? 'open',
    };
  };

  it.each(['scorm', 'cmi5'] as const)('stops, files and all (%s)', async (kind) => {
    const { who, a, b } = await packaged(kind);
    const [other, gone] = [await seen(who, a, 'scorm'), await seen(who, b, kind)];
    expect(await gone.file()).toBeDefined();
    expect(await gone.session()).toBe('open');

    await hideItem(t.db, b);
    expect(await gone.file()).toBeUndefined();
    expect(await gone.session()).toBe('not_published');
    expect(await other.file()).toBeDefined();
    expect(await other.session()).toBe('open');
  });
});
