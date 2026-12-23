import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ErrorBody } from '@open-lms/contracts';
import {
  openWorld,
  seedTree,
  type Caller,
  type Tree,
  type World,
} from '../../__tests__/org-tree-world.js';

let w: World;
let tree: Tree;

beforeAll(async () => {
  w = await openWorld();
  tree = await seedTree(w.db);
});

afterAll(async () => {
  await w.close();
});

const ABOVE = 'You cannot change a person who may do more than you';
const path = (userId: string) => `/org-units/${tree.sales}/roles/manager/people/${userId}`;

async function managesSales(userId: string): Promise<boolean> {
  const rows = await w.db.query.roleAssignments.findMany({
    where: (row, { eq }) => eq(row.userId, userId),
  });
  return rows.some((row) => row.orgUnitId === tree.sales);
}

type Asks = 'it_admin' | 'admin' | 'manager' | 'author' | 'learner';
type About = 'it_admin' | 'admin' | 'author' | 'learner';

const caller = (asks: Asks): Promise<Caller> =>
  w.signedIn(tree.org, ...(asks === 'learner' ? [] : [asks]));
const person = async (about: About): Promise<string> =>
  (await w.signedIn(tree.org, ...(about === 'learner' ? [] : [about]))).id;

// Who asks, whose team-manager role it is about, and the status of the answer.
const WHO_MAY: [Asks, About, number][] = [
  ['it_admin', 'it_admin', 200],
  ['it_admin', 'admin', 200],
  ['it_admin', 'author', 200],
  ['it_admin', 'learner', 200],
  ['admin', 'it_admin', 403],
  ['admin', 'admin', 200],
  ['admin', 'author', 200],
  ['admin', 'learner', 200],
  ['manager', 'it_admin', 403],
  ['manager', 'learner', 403],
  ['author', 'it_admin', 403],
  ['author', 'learner', 403],
  ['learner', 'it_admin', 403],
  ['learner', 'learner', 403],
];

describe('who may change the team-manager role of whom', () => {
  it.each(WHO_MAY)('PUT as %s for a person who is %s answers %i', async (asks, about, status) => {
    const by = await caller(asks);
    const userId = await person(about);

    const res = await w.as(by).put(path(userId));

    expect(res.status).toBe(status);
    expect(await managesSales(userId)).toBe(status === 200);
  });

  it.each(WHO_MAY)(
    'DELETE as %s for a person who is %s answers %i',
    async (asks, about, status) => {
      const by = await caller(asks);
      const userId = await person(about);
      await w.giveOver(tree.org, userId, tree.sales);

      const res = await w.as(by).delete(path(userId));

      expect(res.status).toBe(status);
      expect(await managesSales(userId)).toBe(status !== 200);
    },
  );

  it.each(['put', 'delete'] as const)(
    'tells an admin why an IT admin is out of reach, on %s',
    async (method) => {
      const admin = await caller('admin');
      const itAdmin = await person('it_admin');
      await w.giveOver(tree.org, itAdmin, tree.sales);

      const res = await w.as(admin)[method](path(itAdmin));

      expect(ErrorBody.parse(res.body).error).toMatchObject({ code: 'forbidden', message: ABOVE });
    },
  );

  it('still answers 404 for a person who is not there', async () => {
    const admin = await caller('admin');

    expect((await w.as(admin).put(path(crypto.randomUUID()))).status).toBe(404);
  });
});
