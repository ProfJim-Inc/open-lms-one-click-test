import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { schema } from '@open-lms/db';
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
let callers: Record<string, Caller>;

beforeAll(async () => {
  w = await openWorld();
  tree = await seedTree(w.db);
  const over = async (unit: string): Promise<Caller> => {
    const manager = await w.signedIn(tree.org);
    await w.giveOver(tree.org, manager.id, unit);
    return manager;
  };
  callers = {
    'an IT admin': await w.signedIn(tree.org, 'it_admin'),
    'an admin': await w.signedIn(tree.org, 'admin'),
    'a manager of everyone': await w.signedIn(tree.org, 'manager'),
    'a manager over this unit': await over(tree.sales),
    'a manager over another unit': await over(tree.support),
    'a creator': await w.signedIn(tree.org, 'author'),
    'a learner': await w.signedIn(tree.org),
  };
});

afterAll(async () => {
  await w.close();
});

const someone = () => seedPerson(w.db, tree.org, { displayName: 'Someone', status: 'active' });
const placesOf = (userId: string) =>
  w.db.query.orgUnitMembers.findMany({ where: (member, { eq }) => eq(member.userId, userId) });
const member = (userId: string) => `/org-units/${tree.sales}/members/${userId}`;

describe('who may place a person in a unit and remove them', () => {
  it.each(['an IT admin', 'an admin'])('%s may do both', async (who) => {
    const person = await someone();

    const put = await w.as(callers[who]!).put(member(person));
    const del = await w.as(callers[who]!).delete(member(person));

    expect([put.status, del.status]).toEqual([200, 200]);
    expect(await placesOf(person)).toEqual([]);
  });

  it.each([
    'a manager of everyone',
    'a manager over this unit',
    'a manager over another unit',
    'a creator',
    'a learner',
  ])('%s may do neither, and nothing is changed', async (who) => {
    const [placed, other] = [await someone(), await someone()];
    await place(w.db, tree.org, tree.sales, placed);

    const put = await w.as(callers[who]!).put(member(other));
    const del = await w.as(callers[who]!).delete(member(placed));

    expect([put.status, del.status]).toEqual([403, 403]);
    expect(await placesOf(other)).toEqual([]);
    expect(await placesOf(placed)).toHaveLength(1);
  });
});

describe('what removing does to a person who is in one unit only', () => {
  it('leaves them in no unit, moved nowhere, with their account as it was', async () => {
    const person = await someone();
    await place(w.db, tree.org, tree.sales, person);

    const res = await w.as(callers['an admin']!).delete(member(person));

    expect(res.status).toBe(200);
    expect(await placesOf(person)).toEqual([]);
    const [account] = await w.db.select().from(schema.users).where(eq(schema.users.id, person));
    expect(account).toMatchObject({ status: 'active', organisationId: tree.org });
  });
});
