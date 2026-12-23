// @vitest-environment node
import type { OrgUnit } from '@open-lms/contracts';
import { revalidatePath } from 'next/cache';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { aChild, aUnit } from '../../../../../../test/org-units';
import type { ApiResult } from '../../../../../_api/admin-call';
import { createUnit, deleteUnit, fetchUnit, updateUnit } from '../../../../../_api/org-units';
import { changeUnit } from '../change';

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('../../../../../_api/org-units', () => ({
  createUnit: vi.fn(),
  deleteUnit: vi.fn(),
  fetchUnit: vi.fn(),
  updateUnit: vi.fn(),
}));

const NORTH = aUnit({ name: 'North', childCount: 1 });
const HARBOUR = aChild(NORTH, { name: 'Harbour' });
const SOUTH = aUnit({ name: 'South' });
const ok = <T>(data: T): ApiResult<T> => ({ ok: true, data });
const failure = <T>(kind: string, extra: object = {}) =>
  ({ ok: false, kind, ...extra }) as ApiResult<T>;
const MOVE = { kind: 'move', id: HARBOUR.id, parentId: SOUTH.id } as const;

/** What a read finds after a refusal, by id. */
function fresh(...units: OrgUnit[]): void {
  vi.mocked(fetchUnit).mockImplementation(async (id) => {
    const unit = units.find((candidate) => candidate.id === id);
    return unit ? ok(unit) : failure('not_found');
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  fresh(NORTH, HARBOUR, SOUTH);
});

describe('changing the tree: what is sent', () => {
  it('adds a unit with its name trimmed', async () => {
    vi.mocked(createUnit).mockResolvedValue(ok(HARBOUR));
    const result = await changeUnit({
      kind: 'create',
      name: '  Harbour ',
      unitKind: 'team',
      parentId: NORTH.id,
    });
    expect(createUnit).toHaveBeenCalledWith({ name: 'Harbour', kind: 'team', parentId: NORTH.id });
    expect(result).toEqual({ kind: 'done', unit: HARBOUR });
  });

  it('renames, sending only the name', async () => {
    vi.mocked(updateUnit).mockResolvedValue(ok(HARBOUR));
    await changeUnit({ kind: 'rename', id: HARBOUR.id, name: 'Harbour' });
    expect(updateUnit).toHaveBeenCalledWith(HARBOUR.id, { name: 'Harbour' });
  });

  it('moves, sending only the new parent, null for the top', async () => {
    vi.mocked(updateUnit).mockResolvedValue(ok(HARBOUR));
    await changeUnit({ kind: 'move', id: HARBOUR.id, parentId: null });
    expect(updateUnit).toHaveBeenCalledWith(HARBOUR.id, { parentId: null });
  });

  it('deletes', async () => {
    vi.mocked(deleteUnit).mockResolvedValue(ok(null));
    expect(await changeUnit({ kind: 'delete', id: HARBOUR.id })).toEqual({
      kind: 'done',
      unit: null,
    });
  });

  it('makes the browser ask again for what it showed after a change', async () => {
    vi.mocked(deleteUnit).mockResolvedValue(ok(null));
    await changeUnit({ kind: 'delete', id: HARBOUR.id });
    expect(revalidatePath).toHaveBeenCalledWith('/admin/organisation', 'layout');
  });
});

describe('changing the tree: input is checked again on the server', () => {
  it.each([
    { kind: 'rename', id: HARBOUR.id, name: '   ' },
    { kind: 'rename', id: HARBOUR.id, name: 'a\nb' },
    { kind: 'rename', id: HARBOUR.id, name: 'x'.repeat(201) },
  ])('refuses a name the API would refuse, without sending it', async (action) => {
    expect(await changeUnit(action)).toEqual({ kind: 'invalid' });
    expect(updateUnit).not.toHaveBeenCalled();
  });

  it.each([
    null,
    'move',
    { kind: 'move', id: 'not-an-id', parentId: null },
    { kind: 'drop', id: HARBOUR.id },
  ])('fails plainly on anything that is not a change: %j', async (action) => {
    expect(await changeUnit(action)).toEqual({ kind: 'failed', requestId: null });
  });
});

describe('changing the tree: refusals', () => {
  it('says the new parent is gone when the unit is still there', async () => {
    vi.mocked(updateUnit).mockResolvedValue(failure('not_found'));
    fresh(NORTH, HARBOUR);
    expect(await changeUnit(MOVE)).toEqual({ kind: 'refused', refusal: { reason: 'parent_gone' } });
  });

  it('says the unit is gone when it is', async () => {
    vi.mocked(updateUnit).mockResolvedValue(failure('not_found'));
    fresh(NORTH, SOUTH);
    expect(await changeUnit(MOVE)).toEqual({ kind: 'gone' });
  });

  it('says the parent is gone for an add under a deleted unit', async () => {
    vi.mocked(createUnit).mockResolvedValue(failure('not_found'));
    const add = { kind: 'create', name: 'New', unitKind: 'team', parentId: SOUTH.id };
    expect(await changeUnit(add)).toEqual({ kind: 'refused', refusal: { reason: 'parent_gone' } });
  });

  it('works out a cycle from the tree as it is now', async () => {
    vi.mocked(updateUnit).mockResolvedValue(failure('conflict', { paths: [] }));
    fresh(NORTH, HARBOUR, aChild(HARBOUR, { id: SOUTH.id }));
    expect(await changeUnit(MOVE)).toEqual({
      kind: 'refused',
      refusal: { reason: 'inside_itself' },
    });
  });

  it('says a name is taken', async () => {
    vi.mocked(updateUnit).mockResolvedValue(failure('conflict', { paths: ['body.name'] }));
    const result = await changeUnit({ kind: 'rename', id: HARBOUR.id, name: 'Mill' });
    expect(result).toEqual({ kind: 'refused', refusal: { reason: 'name_taken' } });
  });

  it('says what is still in a unit that cannot be deleted, with fresh counts', async () => {
    vi.mocked(deleteUnit).mockResolvedValue(failure('conflict', { paths: ['children'] }));
    fresh({ ...NORTH, childCount: 4 });
    expect(await changeUnit({ kind: 'delete', id: NORTH.id })).toEqual({
      kind: 'refused',
      refusal: { reason: 'in_use', inUse: expect.objectContaining({ units: 4, people: 0 }) },
    });
  });

  it('says the unit is gone when it went while the change was refused', async () => {
    vi.mocked(deleteUnit).mockResolvedValue(failure('conflict', { paths: [] }));
    fresh();
    expect(await changeUnit({ kind: 'delete', id: NORTH.id })).toEqual({ kind: 'gone' });
  });

  it('does not call a unit gone when it only could not be read again', async () => {
    vi.mocked(fetchUnit).mockResolvedValue(failure('unavailable', { reason: 'network' }));
    vi.mocked(updateUnit).mockResolvedValue(failure('conflict', { paths: ['body.name'] }));
    expect(await changeUnit({ kind: 'rename', id: HARBOUR.id, name: 'Mill' })).toEqual({
      kind: 'refused',
      refusal: { reason: 'name_taken' },
    });
    vi.mocked(updateUnit).mockResolvedValue(failure('not_found'));
    expect(await changeUnit(MOVE)).toEqual({ kind: 'failed', requestId: null });
  });

  it('says permission was lost on a 403', async () => {
    vi.mocked(updateUnit).mockResolvedValue(failure('forbidden'));
    expect(await changeUnit(MOVE)).toEqual({
      kind: 'refused',
      refusal: { reason: 'permission_lost' },
    });
  });

  it.each([
    [failure('unavailable', { reason: 'network' }), { kind: 'unreachable' }],
    [failure('unreadable', { requestId: null }), { kind: 'unreachable' }],
    [failure('unavailable', { reason: 'auth' }), { kind: 'failed', requestId: null }],
    [failure('error', { requestId: 'req-9' }), { kind: 'failed', requestId: 'req-9' }],
    [failure('signed_out'), { kind: 'signed_out' }],
    [failure('account', { state: 'deactivated' }), { kind: 'signed_out' }],
    [failure('invalid', { paths: ['body.name'] }), { kind: 'invalid' }],
    [failure('invalid', { paths: ['body.parentId'] }), { kind: 'failed', requestId: null }],
  ])('turns %j into a plain result', async (answer, expected) => {
    vi.mocked(updateUnit).mockResolvedValue(answer as ApiResult<OrgUnit>);
    expect(await changeUnit(MOVE)).toEqual(expected);
  });

  it('does not ask the browser to refresh after a change that may not have been made', async () => {
    vi.mocked(updateUnit).mockResolvedValue(failure('unavailable', { reason: 'network' }));
    await changeUnit(MOVE);
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});
