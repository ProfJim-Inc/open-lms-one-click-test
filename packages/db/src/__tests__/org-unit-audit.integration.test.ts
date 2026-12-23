import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { openTestDb, seedOrganisation, seedPerson, seedUnit, type OpenTestDb } from './test-db.js';
import { type AuditActor } from '../audit.js';
import { addUnitMember, giveUnitRole, removeUnitMember, removeUnitRole } from '../org-unit-held.js';
import { createUnit, updateUnit } from '../org-units-change.js';
import { deleteUnit } from '../org-units-delete.js';
import * as schema from '../schema.js';

const { auditEvents, orgUnitMembers, orgUnits, roleAssignments } = schema;
const role = 'manager';

let t: OpenTestDb;
let org: string;
let actor: AuditActor;
let unitId: string;
let userId: string;

beforeAll(async () => {
  t = await openTestDb();
});

afterAll(async () => {
  await t.close();
});

beforeEach(async () => {
  org = await seedOrganisation(t.db);
  actor = { id: await seedPerson(t.db, org), organisationId: org, requestId: 'req-1' };
  unitId = await seedUnit(t.db, org, { name: 'Sales' });
  userId = await seedPerson(t.db, org, { status: 'active' });
});

const recorded = () =>
  t.db
    .select({
      action: auditEvents.action,
      targetType: auditEvents.targetType,
      targetId: auditEvents.targetId,
      details: auditEvents.details,
      actorId: auditEvents.actorId,
      requestId: auditEvents.requestId,
    })
    .from(auditEvents)
    .where(eq(auditEvents.organisationId, org));

const by = () => ({ actorId: actor.id, requestId: 'req-1' });
const aboutUnit = (action: string, targetId: string, details = {}) => [
  { action, targetType: 'unit', targetId, details, ...by() },
];
const aboutPerson = (action: string, details = {}) => ({
  action,
  targetType: 'person',
  targetId: userId,
  details: { unitId, ...details },
  ...by(),
});

describe('a change to a unit made by hand is recorded', () => {
  it('when it is created', async () => {
    const made = await createUnit(t.db, actor, { name: 'Leeds', kind: 'team', parentId: unitId });

    expect(await recorded()).toEqual(
      aboutUnit('unit.created', 'unit' in made ? made.unit.id : 'refused'),
    );
  });

  it.each([
    ['renamed', { name: 'Field sales' }, ['name']],
    ['given another kind', { kind: 'division' as const }, ['kind']],
    ['changed in two ways at once', { name: 'Field', kind: 'division' as const }, ['name', 'kind']],
  ])('when it is %s, naming what changed and never the values', async (_what, patch, changed) => {
    await updateUnit(t.db, actor, unitId, patch);

    expect(await recorded()).toEqual(aboutUnit('unit.updated', unitId, { changed }));
  });

  it('when it is moved', async () => {
    await updateUnit(t.db, actor, unitId, { parentId: await seedUnit(t.db, org) });

    expect(await recorded()).toEqual(aboutUnit('unit.updated', unitId, { changed: ['parentId'] }));
  });

  it('when it is deleted, with the name it had', async () => {
    await deleteUnit(t.db, actor, unitId);

    expect(await recorded()).toEqual(aboutUnit('unit.deleted', unitId, { name: 'Sales' }));
  });

  it('but not when nothing changed, or the change was refused', async () => {
    await updateUnit(t.db, actor, unitId, { name: 'Sales' });
    await createUnit(t.db, actor, { name: 'sales', kind: 'team', parentId: null });
    await updateUnit(t.db, actor, unitId, { parentId: unitId });
    await deleteUnit(t.db, actor, crypto.randomUUID());

    expect(await recorded()).toEqual([]);
  });
});

describe('who is in a unit and who holds a role over it is recorded about the person', () => {
  it('when they are placed and taken out by hand', async () => {
    await addUnitMember(t.db, actor, { unitId, userId });
    await removeUnitMember(t.db, actor, { unitId, userId });

    expect(await recorded()).toEqual([
      aboutPerson('unit.member_added'),
      aboutPerson('unit.member_removed'),
    ]);
  });

  it('when a role over the unit is given and removed by hand', async () => {
    await giveUnitRole(t.db, actor, { unitId, userId, role });
    await removeUnitRole(t.db, actor, { unitId, userId, role });

    expect(await recorded()).toEqual([
      aboutPerson('unit.role_given', { role }),
      aboutPerson('unit.role_removed', { role }),
    ]);
  });

  it('when what was given by hand is removed and another source still gives it', async () => {
    const place = { organisationId: org, orgUnitId: unitId, userId };
    await t.db.insert(orgUnitMembers).values([place, { ...place, source: 'hr' }]);

    await removeUnitMember(t.db, actor, { unitId, userId });

    expect(await recorded()).toEqual([aboutPerson('unit.member_removed')]);
  });

  it('but not when it was so already, or there was nothing to remove', async () => {
    const place = { organisationId: org, orgUnitId: unitId, userId };
    await t.db.insert(orgUnitMembers).values(place);
    await t.db.insert(roleAssignments).values({ ...place, role });
    const other = await seedPerson(t.db, org);

    await addUnitMember(t.db, actor, { unitId, userId });
    await giveUnitRole(t.db, actor, { unitId, userId, role });
    await removeUnitMember(t.db, actor, { unitId, userId: other });
    await removeUnitRole(t.db, actor, { unitId, userId: other, role });

    expect(await recorded()).toEqual([]);
  });
});

describe('a change whose record cannot be written', () => {
  // The database refuses this id in the record, after the change itself went through.
  const unwritable = (): AuditActor => ({ ...actor, id: 'not-a-uuid' });
  const stored = async () => ({
    units: await t.db.select().from(orgUnits).where(eq(orgUnits.organisationId, org)),
    places: await t.db.select().from(orgUnitMembers).where(eq(orgUnitMembers.userId, userId)),
    roles: await t.db.select().from(roleAssignments).where(eq(roleAssignments.userId, userId)),
  });

  it.each<[string, () => Promise<unknown>]>([
    ['creating', () => createUnit(t.db, unwritable(), { name: 'N', kind: 'team', parentId: null })],
    ['renaming', () => updateUnit(t.db, unwritable(), unitId, { name: 'New' })],
    ['placing', () => addUnitMember(t.db, unwritable(), { unitId, userId })],
    ['giving a role', () => giveUnitRole(t.db, unwritable(), { unitId, userId, role })],
  ])('is undone: %s', async (_what, change) => {
    const before = await stored();

    await expect(change()).rejects.toThrow();

    expect(await stored()).toEqual(before);
  });

  it('is undone: deleting, taking out and removing a role', async () => {
    const place = { organisationId: org, orgUnitId: unitId, userId };
    const empty = await seedUnit(t.db, org);
    await t.db.insert(orgUnitMembers).values(place);
    await t.db.insert(roleAssignments).values({ ...place, role });
    const before = await stored();

    await expect(deleteUnit(t.db, unwritable(), empty)).rejects.toThrow();
    await expect(removeUnitMember(t.db, unwritable(), { unitId, userId })).rejects.toThrow();
    await expect(removeUnitRole(t.db, unwritable(), { unitId, userId, role })).rejects.toThrow();

    expect(await stored()).toEqual(before);
  });
});
