// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { aMapping, MAPPING_ID } from '../../../../../../../test/sign-in';
import { addMapping, changeMappingRole, removeMapping } from '../mappings';

const api = vi.hoisted(() => ({
  createGroupRoleMapping: vi.fn(),
  updateGroupRoleMapping: vi.fn(),
  deleteGroupRoleMapping: vi.fn(),
  revalidatePath: vi.fn(),
}));
vi.mock('../../../../../../_api/group-role-mappings', () => api);
vi.mock('next/cache', () => ({ revalidatePath: api.revalidatePath }));

const PAGE = '/admin/settings/sign-in';
const ok = <T>(data: T) => ({ ok: true, data });
const no = (kind: string, more: object = {}) => ({ ok: false, kind, ...more });
const refused = (reason: string, requestId: string | null = null) => ({
  kind: 'refused',
  reason,
  requestId,
});
const info = vi.spyOn(console, 'info').mockImplementation(() => undefined);

beforeEach(() => {
  Object.values(api).forEach((mock) => mock.mockReset());
  info.mockClear();
});

describe('adding a mapping', () => {
  it('sends the group exactly as it was typed, and shows the page fresh', async () => {
    api.createGroupRoleMapping.mockResolvedValue(ok(aMapping()));
    const asked = { groupPath: '/LMS Admins ', role: 'admin' };
    expect(await addMapping(asked)).toEqual({ kind: 'added', id: MAPPING_ID });
    expect(api.createGroupRoleMapping).toHaveBeenCalledWith(asked);
    expect(api.revalidatePath).toHaveBeenCalledWith(PAGE);
  });

  it('logs which mapping was added, and not the group', async () => {
    api.createGroupRoleMapping.mockResolvedValue(ok(aMapping()));
    await addMapping({ groupPath: '/LMS-Admins', role: 'admin' });
    expect(info).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(info.mock.calls)).toContain(MAPPING_ID);
    expect(JSON.stringify(info.mock.calls)).not.toContain('LMS-Admins');
  });

  it.each([
    [{ groupPath: 'LMS-Admins', role: 'admin' }, ['groupPath']],
    [{ groupPath: '/LMS-Admins', role: 'owner' }, ['role']],
    [{ groupPath: '', role: '' }, ['groupPath', 'role']],
  ])('names the field that is wrong before asking the API: %j', async (input, fields) => {
    expect(await addMapping(input)).toEqual({ kind: 'invalid', fields });
    expect(api.createGroupRoleMapping).not.toHaveBeenCalled();
  });

  it('names the field the API refused', async () => {
    api.createGroupRoleMapping.mockResolvedValue(no('invalid', { paths: ['body.groupPath'] }));
    expect(await addMapping({ groupPath: '/LMS-Admins', role: 'admin' })).toEqual({
      kind: 'invalid',
      fields: ['groupPath'],
    });
  });

  it('says the group already gives the role', async () => {
    api.createGroupRoleMapping.mockResolvedValue(no('conflict'));
    expect(await addMapping({ groupPath: '/LMS-Admins', role: 'admin' })).toEqual(
      refused('duplicate'),
    );
    expect(api.revalidatePath).not.toHaveBeenCalled();
  });

  it.each([
    ['forbidden', {}, 'not_allowed'],
    ['unavailable', { reason: 'network' }, 'unreachable'],
    ['unavailable', { reason: 'auth' }, 'failed'],
    ['unreadable', { requestId: null }, 'unreachable'],
    ['signed_out', {}, 'signed_out'],
    ['account', { state: 'deactivated' }, 'signed_out'],
  ])('turns %s into a plain reason', async (kind, more, reason) => {
    api.createGroupRoleMapping.mockResolvedValue(no(kind, more));
    expect(await addMapping({ groupPath: '/LMS-Admins', role: 'admin' })).toEqual(refused(reason));
  });

  it('keeps the reference of an error for support', async () => {
    api.createGroupRoleMapping.mockResolvedValue(no('error', { requestId: 'req-7' }));
    expect(await addMapping({ groupPath: '/LMS-Admins', role: 'admin' })).toEqual(
      refused('failed', 'req-7'),
    );
  });
});

describe('changing the role a group gives', () => {
  it('sends only the role', async () => {
    api.updateGroupRoleMapping.mockResolvedValue(ok(aMapping({ role: 'author' })));
    expect(await changeMappingRole(MAPPING_ID, 'author')).toEqual({ kind: 'changed' });
    expect(api.updateGroupRoleMapping).toHaveBeenCalledWith(MAPPING_ID, { role: 'author' });
    expect(api.revalidatePath).toHaveBeenCalledWith(PAGE);
  });

  it('asks the API for nothing when the id or the role is not one', async () => {
    expect(await changeMappingRole('../me', 'author')).toEqual(refused('failed'));
    expect(await changeMappingRole(MAPPING_ID, 'owner')).toEqual(refused('failed'));
    expect(api.updateGroupRoleMapping).not.toHaveBeenCalled();
  });

  it('says why the API would not change it', async () => {
    api.updateGroupRoleMapping.mockResolvedValueOnce(no('conflict'));
    expect(await changeMappingRole(MAPPING_ID, 'author')).toEqual(refused('change_refused'));
    api.updateGroupRoleMapping.mockResolvedValueOnce(no('not_found'));
    expect(await changeMappingRole(MAPPING_ID, 'author')).toEqual(refused('gone'));
  });
});

describe('removing a mapping', () => {
  it('removes it and shows the page fresh', async () => {
    api.deleteGroupRoleMapping.mockResolvedValue(ok(null));
    expect(await removeMapping(MAPPING_ID)).toEqual({ kind: 'removed' });
    expect(api.deleteGroupRoleMapping).toHaveBeenCalledWith(MAPPING_ID);
    expect(api.revalidatePath).toHaveBeenCalledWith(PAGE);
  });

  it('asks the API for nothing when the id is not one', async () => {
    expect(await removeMapping('../me')).toEqual(refused('failed'));
    expect(api.deleteGroupRoleMapping).not.toHaveBeenCalled();
  });

  it('says the last IT admin stays, and shows the page fresh when the mapping is gone', async () => {
    api.deleteGroupRoleMapping.mockResolvedValueOnce(no('conflict'));
    expect(await removeMapping(MAPPING_ID)).toEqual(refused('last_admin'));
    expect(api.revalidatePath).not.toHaveBeenCalled();
    api.deleteGroupRoleMapping.mockResolvedValueOnce(no('not_found'));
    expect(await removeMapping(MAPPING_ID)).toEqual(refused('gone'));
    expect(api.revalidatePath).toHaveBeenCalledWith(PAGE);
  });
});
