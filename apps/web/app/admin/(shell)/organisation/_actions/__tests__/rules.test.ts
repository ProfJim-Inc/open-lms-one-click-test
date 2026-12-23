// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { aChild, aUnit } from '../../../../../../test/org-units';
import { whyConflict, whyNot, type UnitAction } from '../rules';

const NORTH = aUnit({ name: 'North', childCount: 1 });
const HARBOUR = aChild(NORTH, { name: 'Harbour', childCount: 1 });
const DOCK = aChild(HARBOUR, { name: 'Dock' });
const SOUTH = aUnit({ name: 'South' });
const TEAM = aUnit({ name: 'Quay team', kind: 'team' });
const SYNCED = aUnit({ name: 'Synced', source: 'scim' });

const NOTHING = {
  units: 0,
  people: 0,
  roles: false,
  rules: false,
  paths: false,
  mappings: false,
  other: false,
};

const move = (unit = NORTH, parentId: string | null = SOUTH.id): UnitAction => ({
  kind: 'move',
  id: unit.id,
  parentId,
});
const rename = (unit = NORTH): UnitAction => ({ kind: 'rename', id: unit.id, name: 'New name' });
const remove = (unit = NORTH): UnitAction => ({ kind: 'delete', id: unit.id });
const create = (unitKind: 'division' | 'team', parentId: string | null): UnitAction => ({
  kind: 'create',
  name: 'New',
  unitKind,
  parentId,
});

describe('what is refused before it is sent', () => {
  it('allows a plain move, rename, delete and add', () => {
    expect(whyNot(move(), NORTH, SOUTH)).toBeNull();
    expect(whyNot(rename(), NORTH, null)).toBeNull();
    expect(whyNot(remove(), NORTH, null)).toBeNull();
    expect(whyNot(create('team', TEAM.id), null, TEAM)).toBeNull();
  });

  it.each([move(SYNCED), rename(SYNCED), remove(SYNCED)])(
    'refuses to change a unit a sync keeps',
    (action) => {
      expect(whyNot(action, SYNCED, SOUTH)).toBe('synced');
    },
  );

  it('refuses to move a unit under itself', () => {
    expect(whyNot(move(NORTH, NORTH.id), NORTH, NORTH)).toBe('inside_itself');
  });

  it('refuses to move a unit under a unit below it, at any depth', () => {
    expect(whyNot(move(NORTH, DOCK.id), NORTH, DOCK)).toBe('inside_itself');
  });

  it('refuses to put a division under a team, moved or added', () => {
    expect(whyNot(move(NORTH, TEAM.id), NORTH, TEAM)).toBe('division_under_team');
    expect(whyNot(create('division', TEAM.id), null, TEAM)).toBe('division_under_team');
  });

  it('allows a team under a team', () => {
    expect(
      whyNot(move(aUnit({ kind: 'team' }), TEAM.id), aUnit({ kind: 'team' }), TEAM),
    ).toBeNull();
  });

  it('allows a move to the top', () => {
    expect(whyNot(move(HARBOUR, null), HARBOUR, null)).toBeNull();
  });
});

describe('why the API said no, from what it named and the tree as it is now', () => {
  it('reads a taken name from the detail the API gives', () => {
    expect(whyConflict(rename(), ['body.name'], NORTH, null)).toEqual({ reason: 'name_taken' });
  });

  it('first gives a reason that shows in the fresh unit, as the API checks it first', () => {
    expect(whyConflict(rename(SYNCED), ['body.name'], SYNCED, null)).toEqual({ reason: 'synced' });
  });

  it('reads a cycle made by someone else from the fresh target', () => {
    const movedUnder = aChild(NORTH, { id: SOUTH.id });
    expect(whyConflict(move(NORTH, SOUTH.id), [], NORTH, movedUnder)).toEqual({
      reason: 'inside_itself',
    });
  });

  it('says what still hangs on a unit that cannot be deleted', () => {
    const busy = { ...NORTH, childCount: 2, memberCount: 5 };
    expect(whyConflict(remove(busy), ['children', 'members', 'roles'], busy, null)).toEqual({
      reason: 'in_use',
      inUse: { ...NOTHING, units: 2, people: 5, roles: true },
    });
  });

  it('names only what the API named', () => {
    expect(whyConflict(remove(), ['roles'], NORTH, null)).toEqual({
      reason: 'in_use',
      inUse: { ...NOTHING, roles: true },
    });
  });

  it.each([
    ['a course assigned to it', ['rules'], { rules: true }],
    ['a learning path assigned to it', ['paths'], { paths: true }],
    ['a sign-in group that gives a role over it', ['mappings'], { mappings: true }],
    [
      'both, with a manager',
      ['roles', 'mappings', 'rules'],
      { roles: true, mappings: true, rules: true },
    ],
    ['something this page does not know', ['badges'], { other: true }],
    ['that beside something it knows', ['rules', 'badges'], { rules: true, other: true }],
  ])('knows a unit is in use for %s', (_what, paths, named) => {
    expect(whyConflict(remove(), paths, NORTH, null)).toEqual({
      reason: 'in_use',
      inUse: { ...NOTHING, ...named },
    });
  });

  it('leaves a delete the API refuses without naming anything as one to try again', () => {
    expect(whyConflict(remove(), [], NORTH, null)).toEqual({ reason: 'conflict' });
  });

  it('reads a tree that would be too deep from the detail the API gives', () => {
    expect(whyConflict(move(), ['depth'], NORTH, SOUTH)).toEqual({ reason: 'too_deep' });
    const add = { kind: 'create', name: 'New', unitKind: 'team', parentId: SOUTH.id } as const;
    expect(whyConflict(add, ['depth'], null, SOUTH)).toEqual({ reason: 'too_deep' });
  });

  it('gives no made-up reason for a conflict it cannot explain', () => {
    expect(whyConflict(move(), [], NORTH, SOUTH)).toEqual({ reason: 'conflict' });
    expect(whyConflict(rename(), [], null, null)).toEqual({ reason: 'conflict' });
  });
});
