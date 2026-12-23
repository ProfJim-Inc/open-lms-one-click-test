import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PathLearners, PathReport, ReportedPaths } from '@open-lms/contracts';
import { schema } from '@open-lms/db';
import { seedPerson, seedUnit } from '@open-lms/db/testing';
import { errorOf, PAST, pathCalls, toPerson } from '../../__tests__/learning-paths.js';
import { openWorld, type Actor, type World } from '../../__tests__/world.js';

const REPORTS = '/progress/learning-paths';

let w: World;
let admin: Actor;
let to: ReturnType<typeof pathCalls>;

beforeAll(async () => {
  w = await openWorld();
  admin = await w.actor(['admin']);
  to = pathCalls(w, admin);
});

afterAll(async () => {
  await w.close();
});

/** A path past its due date that two units are on; only the person of the second finished. */
async function latePath() {
  const [north, south] = [await seedUnit(w.db, w.org), await seedUnit(w.db, w.org)];
  const team = await seedUnit(w.db, w.org, { parentId: north });
  const [inTeam, inSouth] = [await to.placedIn(team), await to.placedIn(south)];
  const course = await to.course('Safety');
  const path = await to.path([course]);
  for (const orgUnitId of [north, south]) {
    const target = { kind: 'unit', orgUnitId, includeDescendants: true };
    await to.letDuePass(await to.give(path, target));
  }
  await to.complete(inSouth, course);
  return { path, north, south, inTeam, inSouth };
}

const learnersOf = async (caller: Actor, path: string, query = '') => {
  const res = await caller.call('get', `${REPORTS}/${path}/learners${query}`);
  return PathLearners.parse(res.body);
};
const pathsOf = async (caller: Actor) => {
  const res = await caller.call('get', `${REPORTS}?limit=100`);
  return ReportedPaths.parse(res.body).items.map((path) => path.id);
};

describe('who is late on a learning path', () => {
  it('is counted and listed for a manager of the organisation, without the email of someone with a name', async () => {
    const { path, inTeam, inSouth } = await latePath();
    await w.db.update(schema.users).set({ displayName: 'Ada' }).where(eq(schema.users.id, inTeam));
    const manager = await w.actor(['manager']);

    const counts = await manager.call('get', `${REPORTS}/${path}`);
    const late = await manager.call('get', `${REPORTS}/${path}/learners?status=overdue`);

    expect(PathReport.parse(counts.body)).toEqual({
      id: path,
      title: 'Compliance 2027',
      learners: 2,
      completed: 1,
      overdue: 1,
    });
    expect(PathLearners.parse(late.body).items).toMatchObject([
      { userId: inTeam, overdue: true, dueAt: PAST.toISOString(), completedCourses: 0 },
    ]);
    const all = await learnersOf(manager, path);
    expect(all.items.map((item) => item.userId).sort()).toEqual([inTeam, inSouth].sort());
    expect(JSON.stringify(late.body)).not.toContain('@');
  });

  it('is only about their own people for a manager of a unit, those below it too', async () => {
    const { path, north, south, inTeam, inSouth } = await latePath();
    const [ofNorth, ofSouth] = [await to.managerOf(north), await to.managerOf(south)];

    const northCounts = await ofNorth.call('get', `${REPORTS}/${path}`);
    const southCounts = await ofSouth.call('get', `${REPORTS}/${path}`);

    expect(northCounts.body).toMatchObject({ learners: 1, completed: 0, overdue: 1 });
    expect(southCounts.body).toMatchObject({ learners: 1, completed: 1, overdue: 0 });
    expect((await learnersOf(ofNorth, path)).items.map((i) => i.userId)).toEqual([inTeam]);
    expect((await learnersOf(ofSouth, path)).items.map((i) => i.userId)).toEqual([inSouth]);
    expect((await learnersOf(ofSouth, path, '?status=overdue')).items).toEqual([]);
  });

  it('hides a path none of their people is on from a manager of a unit', async () => {
    const { path, north } = await latePath();
    const elsewhere = await to.path([], 'Board only');
    await to.give(elsewhere, toPerson(await seedPerson(w.db, w.org, { status: 'active' })));
    const manager = await to.managerOf(north);

    expect(await pathsOf(manager)).toEqual([path]);
    for (const rest of ['', '/learners']) {
      const res = await manager.call('get', `${REPORTS}/${elsewhere}${rest}`);
      expect([res.status, errorOf(res).code]).toEqual([404, 'not_found']);
    }
    expect(await pathsOf(admin)).toEqual(expect.arrayContaining([path, elsewhere]));
  });

  it('hides another organisation’s path', async () => {
    const { path } = await latePath();
    const other = await w.actor(['admin'], w.otherOrg);
    expect(await pathsOf(other)).toEqual([]);
    expect((await other.call('get', `${REPORTS}/${path}`)).status).toBe(404);
    expect((await other.call('get', `${REPORTS}/${path}/learners`)).status).toBe(404);
  });

  it('pages through the late people, each once', async () => {
    const unit = await seedUnit(w.db, w.org);
    const people = [await to.placedIn(unit), await to.placedIn(unit), await to.placedIn(unit)];
    const path = await to.path([await to.course('Safety')]);
    const target = { kind: 'unit', orgUnitId: unit, includeDescendants: false };
    await to.letDuePass(await to.give(path, target));

    const first = await learnersOf(admin, path, '?status=overdue&limit=2');
    const rest = `?status=overdue&limit=2&cursor=${first.nextCursor}`;
    const second = await learnersOf(admin, path, rest);

    expect(second.nextCursor).toBeNull();
    const seen = [...first.items, ...second.items].map((item) => item.userId);
    expect(seen).toEqual([...people].sort());
  });
});
