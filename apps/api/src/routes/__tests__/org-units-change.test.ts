import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ErrorBody, ORG_UNIT_LEVELS_MAX, OrgUnit } from '@open-lms/contracts';
import { schema } from '@open-lms/db';
import { seedCourse, seedOrganisation, seedUnit } from '@open-lms/db/testing';
import { eq } from 'drizzle-orm';
import { openWorld, place, type Caller, type World } from '../../__tests__/org-tree-world.js';

let w: World;
let org: string;
let admin: Caller;

beforeAll(async () => {
  w = await openWorld();
  org = await seedOrganisation(w.db);
  admin = await w.signedIn(org, 'admin');
});

afterAll(async () => {
  await w.close();
});

const errorOf = (body: unknown) => ErrorBody.parse(body).error;

const team = (name: string, parentId?: string) => seedUnit(w.db, org, { name, parentId });

const synced = (name: string) => seedUnit(w.db, org, { name, source: 'hr', sourceId: name });

const stored = (id: string) =>
  w.db.query.orgUnits.findFirst({ where: (unit, { eq }) => eq(unit.id, id) });

const unitsOf = (organisationId: string) =>
  w.db.query.orgUnits.findMany({
    where: (unit, { eq }) => eq(unit.organisationId, organisationId),
  });

describe('POST /org-units', () => {
  it('creates a unit made by hand in the caller organisation and answers it', async () => {
    const parent = await seedUnit(w.db, org, { name: 'Created under', kind: 'division' });

    const res = await w
      .as(admin)
      .post('/org-units')
      .send({ name: '  Sales  ', kind: 'division', parentId: parent });

    expect(res.status).toBe(201);
    expect(OrgUnit.parse(res.body)).toEqual(res.body);
    expect(res.body).toMatchObject({
      name: 'Sales',
      kind: 'division',
      parentId: parent,
      source: 'manual',
      path: [{ id: parent, name: 'Created under' }],
      childCount: 0,
      memberCount: 0,
    });
    expect(await stored(res.body.id as string)).toMatchObject({ organisationId: org });
  });

  it('puts a unit at the top when no parent is sent, or null', async () => {
    const without = await w.as(admin).post('/org-units').send({ name: 'Top one', kind: 'team' });
    const withNull = await w
      .as(admin)
      .post('/org-units')
      .send({ name: 'Top two', kind: 'team', parentId: null });

    expect(without.body.parentId).toBeNull();
    expect(withNull.body.parentId).toBeNull();
  });

  it('answers 404 for a parent of another organisation, and creates nothing', async () => {
    const other = await seedOrganisation(w.db);
    const theirs = await seedUnit(w.db, other);
    const before = (await unitsOf(org)).length;

    const res = await w
      .as(admin)
      .post('/org-units')
      .send({ name: 'Under theirs', kind: 'team', parentId: theirs });

    expect(res.status).toBe(404);
    expect(errorOf(res.body).code).toBe('not_found');
    expect(await unitsOf(org)).toHaveLength(before);
    expect(await unitsOf(other)).toHaveLength(1);
  });

  it('answers 409 for a name a unit in the same place already has, whatever the case', async () => {
    const parent = await team('Name parent');
    await team('Taken', parent);

    const res = await w
      .as(admin)
      .post('/org-units')
      .send({ name: 'TAKEN', kind: 'team', parentId: parent });

    expect(res.status).toBe(409);
    expect(errorOf(res.body)).toMatchObject({
      code: 'conflict',
      details: [{ path: 'body.name', message: 'This name is taken' }],
    });
  });

  it('answers 409 for a division under a team', async () => {
    const parent = await team('A team');

    const res = await w
      .as(admin)
      .post('/org-units')
      .send({ name: 'A division', kind: 'division', parentId: parent });

    expect(res.status).toBe(409);
    expect(errorOf(res.body).message).toBe('A division cannot sit under a team');
  });

  it('answers 409 below the deepest level', async () => {
    let parent = await team('Level 1');
    for (let level = 2; level <= schema.MAX_ORG_UNIT_LEVELS; level += 1) {
      parent = await team(`Level ${level}`, parent);
    }

    const res = await w
      .as(admin)
      .post('/org-units')
      .send({ name: 'One too deep', kind: 'team', parentId: parent });

    expect(res.status).toBe(409);
    expect(errorOf(res.body).message).toBe('The tree can be at most 16 levels deep');
    expect(errorOf(res.body).details).toEqual([{ path: 'depth', message: '16' }]);
  });

  it('keeps the limit the contracts state for the screens', () => {
    expect(ORG_UNIT_LEVELS_MAX).toBe(schema.MAX_ORG_UNIT_LEVELS);
  });

  it.each([
    ['no name', { kind: 'team' }],
    ['an empty name', { name: '   ', kind: 'team' }],
    ['a name over 200 characters', { name: 'a'.repeat(201), kind: 'team' }],
    ['a name with a line break', { name: 'Sales\nNorth', kind: 'team' }],
    ['a name with a NUL', { name: 'Sales\u0000', kind: 'team' }],
    ['a name that is not text', { name: 7, kind: 'team' }],
    ['no kind', { name: 'Sales' }],
    ['a kind it does not know', { name: 'Sales', kind: 'squad' }],
    ['a parent that is not an id', { name: 'Sales', kind: 'team', parentId: 'top' }],
    ['a field it does not know', { name: 'Sales', kind: 'team', source: 'hr' }],
    ['an organisation in the body', { name: 'Sales', kind: 'team', organisationId: 'x' }],
  ])('answers 400 for %s', async (_case, body) => {
    const res = await w.as(admin).post('/org-units').send(body);

    expect(res.status).toBe(400);
    expect(errorOf(res.body).code).toBe('validation_failed');
  });

  it('takes a name of exactly 200 characters', async () => {
    const res = await w
      .as(admin)
      .post('/org-units')
      .send({ name: 'n'.repeat(200), kind: 'team' });

    expect(res.status).toBe(201);
  });

  it('refuses a manager, who may see the tree but not change it', async () => {
    const manager = await w.signedIn(org, 'manager');

    const res = await w.as(manager).post('/org-units').send({ name: 'Mine', kind: 'team' });

    expect(res.status).toBe(403);
  });
});

describe('PATCH /org-units/:id', () => {
  it('renames, changes the kind and moves in one request', async () => {
    const parent = await seedUnit(w.db, org, { name: 'Patch parent', kind: 'division' });
    const unit = await team('Before');

    const res = await w
      .as(admin)
      .patch(`/org-units/${unit}`)
      .send({ name: 'After', kind: 'division', parentId: parent });

    expect(res.status).toBe(200);
    expect(OrgUnit.parse(res.body)).toEqual(res.body);
    expect(res.body).toMatchObject({
      id: unit,
      name: 'After',
      kind: 'division',
      parentId: parent,
      path: [{ id: parent, name: 'Patch parent' }],
    });
  });

  it('moves a unit to the top with a null parent', async () => {
    const parent = await team('Was above');
    const unit = await team('Going up', parent);

    const res = await w.as(admin).patch(`/org-units/${unit}`).send({ parentId: null });

    expect(res.body).toMatchObject({ parentId: null, path: [] });
  });

  it('answers 404 for a unit of another organisation, which stays as it was', async () => {
    const theirs = await seedUnit(w.db, await seedOrganisation(w.db), { name: 'Theirs' });

    const res = await w.as(admin).patch(`/org-units/${theirs}`).send({ name: 'Ours now' });

    expect(res.status).toBe(404);
    expect((await stored(theirs))?.name).toBe('Theirs');
  });

  it('answers 404 for a new parent of another organisation, and does not move', async () => {
    const theirs = await seedUnit(w.db, await seedOrganisation(w.db));
    const unit = await team('Stays here');

    const res = await w.as(admin).patch(`/org-units/${unit}`).send({ parentId: theirs });

    expect(res.status).toBe(404);
    expect((await stored(unit))?.parentId).toBeNull();
  });

  it('answers 409 for a move under a unit below it, and does not move', async () => {
    const top = await team('Loop top');
    const bottom = await team('Loop bottom', await team('Loop middle', top));

    const res = await w.as(admin).patch(`/org-units/${top}`).send({ parentId: bottom });

    expect(res.status).toBe(409);
    expect(errorOf(res.body).message).toBe(
      'A unit cannot be moved under itself or under a unit below it',
    );
    expect((await stored(top))?.parentId).toBeNull();
  });

  it('answers 409 for a unit a sync keeps, which stays as it was', async () => {
    const unit = await synced('Kept by HR');

    const res = await w.as(admin).patch(`/org-units/${unit}`).send({ name: 'Renamed by hand' });

    expect(res.status).toBe(409);
    expect(errorOf(res.body).code).toBe('conflict');
    expect((await stored(unit))?.name).toBe('Kept by HR');
  });

  it('answers 409 for a rename to a name beside it', async () => {
    const parent = await team('Rename parent');
    await team('First', parent);
    const second = await team('Second', parent);

    const res = await w.as(admin).patch(`/org-units/${second}`).send({ name: 'first' });

    expect(res.status).toBe(409);
  });

  it.each([
    ['nothing to change', {}],
    ['an empty name', { name: '' }],
    ['a name over 200 characters', { name: 'a'.repeat(201) }],
    ['a kind it does not know', { kind: 'squad' }],
    ['a parent that is not an id', { parentId: 'top' }],
    ['a field it does not know', { source: 'manual' }],
  ])('answers 400 for %s', async (_case, body) => {
    const unit = await team(`Patch 400 ${_case}`);

    const res = await w.as(admin).patch(`/org-units/${unit}`).send(body);

    expect(res.status).toBe(400);
    expect(errorOf(res.body).code).toBe('validation_failed');
  });
});

describe('DELETE /org-units/:id', () => {
  it('deletes a unit nothing hangs on and answers nothing', async () => {
    const unit = await team('To delete');

    const res = await w.as(admin).delete(`/org-units/${unit}`);

    expect(res.status).toBe(204);
    expect(res.text).toBe('');
    expect(await stored(unit)).toBeUndefined();
    expect((await w.as(admin).get(`/org-units/${unit}`)).status).toBe(404);
  });

  it('answers 409 for a unit that holds only a person, and keeps both', async () => {
    const unit = await team('Only a person');
    const person = await w.signedIn(org);
    await place(w.db, org, unit, person.id);

    const res = await w.as(admin).delete(`/org-units/${unit}`);

    expect(res.status).toBe(409);
    expect(errorOf(res.body)).toMatchObject({
      code: 'conflict',
      details: [{ path: 'members', message: 'People in it: 1' }],
    });
    expect(await stored(unit)).toBeDefined();
    expect(
      await w.db.query.orgUnitMembers.findMany({
        where: (member, { eq }) => eq(member.orgUnitId, unit),
      }),
    ).toHaveLength(1);
  });

  it('answers 409 for a unit that only has a role held over it, and keeps both', async () => {
    const unit = await team('Only a role');
    const person = await w.signedIn(org);
    await w.giveOver(org, person.id, unit);

    const res = await w.as(admin).delete(`/org-units/${unit}`);

    expect(res.status).toBe(409);
    expect(errorOf(res.body)).toMatchObject({
      code: 'conflict',
      details: [{ path: 'roles', message: 'Roles held over it: 1' }],
    });
    expect(await stored(unit)).toBeDefined();
    expect(
      await w.db.query.roleAssignments.findMany({
        where: (given, { eq }) => eq(given.orgUnitId, unit),
      }),
    ).toHaveLength(1);
  });

  it('keeps a unit used by a sign-in mapping, even before anyone has signed in', async () => {
    const orgUnitId = await team('Mapped');
    await w.db.insert(schema.groupRoleMappings).values({
      organisationId: org,
      groupPath: '/Leads',
      role: 'manager',
      orgUnitId,
    });

    const res = await w.as(admin).delete(`/org-units/${orgUnitId}`);

    expect(res.status).toBe(409);
    expect(errorOf(res.body).details).toEqual([
      { path: 'mappings', message: 'Sign-in group mappings: 1' },
    ]);
    expect(await stored(orgUnitId)).toBeDefined();
  });

  it('answers 409 for a unit that only has an enrolment rule set on it, and keeps both', async () => {
    const unit = await team('Only a rule');
    const courseId = await seedCourse(w.db, org);
    const rule = { organisationId: org, courseId, kind: 'unit', orgUnitId: unit } as const;
    await w.db.insert(schema.enrolmentRules).values(rule);

    const res = await w.as(admin).delete(`/org-units/${unit}`);

    expect(res.status).toBe(409);
    expect(errorOf(res.body)).toMatchObject({
      code: 'conflict',
      message: 'This unit is still in use. Move or remove what is in it first.',
      details: [
        { path: 'rules', message: 'Enrolment rules set on it, listed under their course: 1' },
      ],
    });
    expect(await stored(unit)).toBeDefined();
    expect(
      await w.db.$count(schema.enrolmentRules, eq(schema.enrolmentRules.courseId, courseId)),
    ).toBe(1);
  });

  it('answers 409 for a unit that only has a learning path given to it', async () => {
    const unit = await team('Only a path');
    const [path] = await w.db
      .insert(schema.learningPaths)
      .values({ organisationId: org, title: 'Onboarding' })
      .returning();
    await w.db
      .insert(schema.learningPathAssignments)
      .values({ organisationId: org, pathId: path.id, kind: 'unit', orgUnitId: unit });

    const res = await w.as(admin).delete(`/org-units/${unit}`);

    expect(res.status).toBe(409);
    expect(errorOf(res.body).details).toEqual([
      { path: 'paths', message: 'Learning paths given to it: 1' },
    ]);
    expect(await stored(unit)).toBeDefined();
  });

  it('answers 409 with what still hangs on the unit, and deletes nothing', async () => {
    const unit = await team('In use');
    await team('Child one', unit);
    await team('Child two', unit);
    const person = await w.signedIn(org);
    await place(w.db, org, unit, person.id);
    await w.giveOver(org, person.id, unit);
    const courseId = await seedCourse(w.db, org);
    await w.db
      .insert(schema.enrolmentRules)
      .values({ organisationId: org, courseId, kind: 'unit', orgUnitId: unit });

    const res = await w.as(admin).delete(`/org-units/${unit}`);

    expect(res.status).toBe(409);
    expect(errorOf(res.body)).toMatchObject({
      code: 'conflict',
      details: [
        { path: 'children', message: 'Units directly under it: 2' },
        { path: 'members', message: 'People in it: 1' },
        { path: 'roles', message: 'Roles held over it: 1' },
        { path: 'rules', message: 'Enrolment rules set on it, listed under their course: 1' },
      ],
    });
    expect(await stored(unit)).toBeDefined();
    expect(
      await w.db.query.orgUnitMembers.findMany({
        where: (member, { eq }) => eq(member.orgUnitId, unit),
      }),
    ).toHaveLength(1);
  });

  it('names only what is there', async () => {
    const unit = await team('Only a child');
    await team('The child', unit);

    const res = await w.as(admin).delete(`/org-units/${unit}`);

    expect(errorOf(res.body).details).toEqual([
      { path: 'children', message: 'Units directly under it: 1' },
    ]);
  });

  it('answers 409 for a unit a sync keeps', async () => {
    const unit = await synced('Kept, not deleted');

    expect((await w.as(admin).delete(`/org-units/${unit}`)).status).toBe(409);
    expect(await stored(unit)).toBeDefined();
  });

  it('answers 404 for a unit of another organisation, which stays', async () => {
    const theirs = await seedUnit(w.db, await seedOrganisation(w.db));

    expect((await w.as(admin).delete(`/org-units/${theirs}`)).status).toBe(404);
    expect(await stored(theirs)).toBeDefined();
  });

  it('answers 404 the second time', async () => {
    const unit = await team('Deleted twice');
    await w.as(admin).delete(`/org-units/${unit}`);

    expect((await w.as(admin).delete(`/org-units/${unit}`)).status).toBe(404);
  });
});
