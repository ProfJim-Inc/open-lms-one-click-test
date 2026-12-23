// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { aGroup, GROUP_ID, MEMBER_ID } from '../../../../../../../test/groups';
import { changeGroup, makeGroup, removeGroup } from '../change';
import { addMembers, removeMembers } from '../members';

const api = vi.hoisted(() => ({
  createGroup: vi.fn(),
  updateGroup: vi.fn(),
  deleteGroup: vi.fn(),
  fetchGroup: vi.fn(),
  addGroupMembers: vi.fn(),
  removeGroupMembers: vi.fn(),
  revalidatePath: vi.fn(),
}));
vi.mock('../../../../../../_api/groups', () => api);
vi.mock('next/cache', () => ({ revalidatePath: api.revalidatePath }));

const ok = <T>(data: T) => ({ ok: true, data });
const no = (kind: string, more: object = {}) => ({ ok: false, kind, ...more });
const refused = (reason: string, requestId: string | null = null) => ({
  kind: 'refused',
  reason,
  requestId,
});

beforeEach(() => Object.values(api).forEach((mock) => mock.mockReset()));

describe('making a group', () => {
  it('sends the name as the contract tidies it, and names the new group', async () => {
    api.createGroup.mockResolvedValue(ok(aGroup()));
    expect(await makeGroup({ name: '  Field   sales ', description: '' })).toEqual({
      kind: 'created',
      id: GROUP_ID,
    });
    expect(api.createGroup).toHaveBeenCalledWith({ name: 'Field sales', description: null });
    expect(api.revalidatePath).toHaveBeenCalledWith('/admin/people', 'layout');
  });

  it('names the field that is wrong before asking the API', async () => {
    expect(await makeGroup({ name: '   ' })).toEqual({ kind: 'invalid', fields: ['name'] });
    expect(await makeGroup({ name: 'A', description: 'x'.repeat(2001) })).toEqual({
      kind: 'invalid',
      fields: ['description'],
    });
    expect(api.createGroup).not.toHaveBeenCalled();
  });

  it('says another group has the name', async () => {
    api.createGroup.mockResolvedValue(no('conflict', { paths: ['body.name'] }));
    expect(await makeGroup({ name: 'Field sales' })).toEqual(refused('name_taken'));
  });

  it.each([
    ['forbidden', {}, 'not_allowed'],
    ['unavailable', { reason: 'network' }, 'unreachable'],
    ['unavailable', { reason: 'auth' }, 'failed'],
    ['unreadable', { requestId: null }, 'unreachable'],
    ['signed_out', {}, 'signed_out'],
    ['account', { state: 'deactivated' }, 'signed_out'],
  ])('turns %s into a plain reason', async (kind, more, reason) => {
    api.createGroup.mockResolvedValue(no(kind, more));
    expect(await makeGroup({ name: 'Field sales' })).toEqual(refused(reason));
  });

  it('keeps the reference of an error for support', async () => {
    api.createGroup.mockResolvedValue(no('error', { requestId: 'req-7' }));
    expect(await makeGroup({ name: 'Field sales' })).toEqual(refused('failed', 'req-7'));
  });
});

describe('a permission lost while the page is open', () => {
  it('has the screens ask again, except behind the form for a new group', async () => {
    api.createGroup.mockResolvedValue(no('forbidden'));
    expect(await makeGroup({ name: 'x' })).toEqual(refused('not_allowed'));
    expect(api.revalidatePath).not.toHaveBeenCalled();
    api.updateGroup.mockResolvedValue(no('forbidden'));
    expect(await changeGroup(GROUP_ID, { name: 'x' })).toEqual(refused('not_allowed'));
    expect(api.revalidatePath).toHaveBeenCalledTimes(1);
    api.addGroupMembers.mockResolvedValue(no('forbidden'));
    expect(await addMembers(GROUP_ID, [MEMBER_ID])).toEqual(refused('not_allowed'));
    expect(api.revalidatePath).toHaveBeenCalledTimes(2);
  });
});

describe('changing a group', () => {
  it('saves a new name and clears a description', async () => {
    api.updateGroup.mockResolvedValue(ok(aGroup({ name: 'Road sales', description: null })));
    const result = await changeGroup(GROUP_ID, { name: 'Road sales', description: '' });
    expect(result).toMatchObject({ kind: 'saved', group: { name: 'Road sales' } });
    expect(api.updateGroup).toHaveBeenCalledWith(GROUP_ID, {
      name: 'Road sales',
      description: null,
    });
  });

  it('refuses a made-up id without asking the API', async () => {
    expect(await changeGroup('../me', { name: 'x' })).toEqual(refused('failed'));
    expect(api.updateGroup).not.toHaveBeenCalled();
  });

  it('tells a sync taking the group over from a name clash', async () => {
    api.updateGroup.mockResolvedValue(no('conflict'));
    expect(await changeGroup(GROUP_ID, { name: 'x' })).toEqual(refused('synced'));
    api.updateGroup.mockResolvedValue(no('conflict', { paths: ['body.name'] }));
    expect(await changeGroup(GROUP_ID, { name: 'x' })).toEqual(refused('name_taken'));
  });

  it('says the group is gone, and has the screens ask again', async () => {
    api.updateGroup.mockResolvedValue(no('not_found'));
    expect(await changeGroup(GROUP_ID, { name: 'x' })).toEqual(refused('gone'));
    expect(api.revalidatePath).toHaveBeenCalled();
  });

  it('puts a refusal of the API on the field it names', async () => {
    api.updateGroup.mockResolvedValue(no('invalid', { paths: ['body.name'] }));
    expect(await changeGroup(GROUP_ID, { name: 'x' })).toEqual({
      kind: 'invalid',
      fields: ['name'],
    });
  });
});

describe('deleting a group', () => {
  it('deletes', async () => {
    api.deleteGroup.mockResolvedValue(ok(null));
    expect(await removeGroup(GROUP_ID)).toEqual({ kind: 'deleted' });
  });

  it('reads the group again to tell a sync from a group in use', async () => {
    api.deleteGroup.mockResolvedValue(no('conflict'));
    api.fetchGroup.mockResolvedValue(ok(aGroup({ source: 'scim' })));
    expect(await removeGroup(GROUP_ID)).toEqual(refused('synced'));
    api.fetchGroup.mockResolvedValue(ok(aGroup()));
    expect(await removeGroup(GROUP_ID)).toEqual(refused('in_use'));
  });

  it('claims neither when that second read fails', async () => {
    api.deleteGroup.mockResolvedValue(no('conflict'));
    api.fetchGroup.mockResolvedValue(no('unavailable', { reason: 'network' }));
    expect(await removeGroup(GROUP_ID)).toEqual(refused('failed'));
    api.fetchGroup.mockResolvedValue(no('not_found'));
    expect(await removeGroup(GROUP_ID)).toEqual(refused('gone'));
  });
});

describe('adding and removing people', () => {
  it('hands back what became of each person', async () => {
    const outcome = { added: [MEMBER_ID], alreadyMembers: [], notAdded: [] };
    api.addGroupMembers.mockResolvedValue(ok(outcome));
    expect(await addMembers(GROUP_ID, [MEMBER_ID])).toEqual({ kind: 'added', outcome });
    expect(api.revalidatePath).toHaveBeenCalled();
  });

  it('refuses ids that are not ids', async () => {
    expect(await addMembers(GROUP_ID, ['nobody'])).toEqual(refused('failed'));
    expect(await removeMembers(GROUP_ID, [])).toEqual(refused('failed'));
  });

  it('says who is still in through the sync', async () => {
    const outcome = {
      removed: [],
      stillMembers: [{ personId: MEMBER_ID, sources: ['scim'] }],
      notMembers: [],
    };
    api.removeGroupMembers.mockResolvedValue(ok(outcome));
    expect(await removeMembers(GROUP_ID, [MEMBER_ID])).toEqual({ kind: 'removed', outcome });
  });

  it('says the group is gone when it went while the page was open', async () => {
    api.removeGroupMembers.mockResolvedValue(no('not_found'));
    expect(await removeMembers(GROUP_ID, [MEMBER_ID])).toEqual(refused('gone'));
  });
});
