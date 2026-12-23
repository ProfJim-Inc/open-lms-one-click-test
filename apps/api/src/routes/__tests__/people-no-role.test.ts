import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ErrorBody, PeoplePage } from '@open-lms/contracts';
import { seedPerson } from '@open-lms/db/testing';
import {
  openWorld,
  place,
  seedTree,
  type Caller,
  type Tree,
  type World,
} from '../../__tests__/org-tree-world.js';

let w: World;
let tree: Tree;
let admin: Caller;
/** Holds manager over Sales only. */
let teamManager: Caller;

async function seedNamed(displayName: string, status: 'active' | 'invited', unitId?: string) {
  const email = `${displayName.toLowerCase().replaceAll(' ', '.')}@example.test`;
  const id = await seedPerson(w.db, tree.org, { displayName, email, status });
  if (unitId) {
    await place(w.db, tree.org, unitId, id);
  }
  return id;
}

beforeAll(async () => {
  w = await openWorld();
  tree = await seedTree(w.db);
  admin = await w.signedIn(tree.org, 'admin');
  teamManager = await w.signedIn(tree.org);
  await w.giveOver(tree.org, teamManager.id, tree.sales);
  await seedNamed('Ada', 'active', tree.sales);
  await seedNamed('Bo', 'invited', tree.leeds);
  await seedNamed('Eve', 'active', tree.support);
  const lead = await seedNamed('Lee', 'active', tree.sales);
  await w.giveOver(tree.org, lead, tree.leeds);
});

afterAll(async () => {
  await w.close();
});

const list = (query: Record<string, string>, caller = admin) =>
  w.as(caller).get('/people').query(query);
const namesOf = (body: unknown) => PeoplePage.parse(body).items.map((item) => item.displayName);

describe('GET /people?role=none', () => {
  it('lists the people who hold no role, and not one who only manages a team', async () => {
    const res = await list({ role: 'none' });
    expect(res.status).toBe(200);
    expect(namesOf(res.body)).toEqual(['Ada', 'Bo', 'Eve']);
  });

  it('filters by status on its own', async () => {
    expect(namesOf((await list({ role: 'none', status: 'invited' })).body)).toEqual(['Bo']);
  });

  it('shows a team manager only the learners of their own teams', async () => {
    const res = await list({ role: 'none' }, teamManager);
    expect(res.status).toBe(200);
    expect(namesOf(res.body)).toEqual(['Ada', 'Bo']);
  });

  it('leaves what a role value returns as it was', async () => {
    const res = await list({ role: 'admin' });
    expect(PeoplePage.parse(res.body).items.map((item) => item.id)).toEqual([admin.id]);
  });

  it('still refuses a value outside the list', async () => {
    const res = await list({ role: 'learner' });
    expect(res.status).toBe(400);
    expect(ErrorBody.parse(res.body).error.code).toBe('validation_failed');
  });
});
