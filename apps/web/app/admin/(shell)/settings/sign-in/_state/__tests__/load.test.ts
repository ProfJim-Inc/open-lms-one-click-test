// @vitest-environment node
import { PERMISSIONS, type Permission } from '@open-lms/contracts';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { aMapping, aToken, UNIT_ID } from '../../../../../../../test/sign-in';
import { loadSignIn } from '../load';

const api = vi.hoisted(() => ({
  fetchGroupRoleMappings: vi.fn(),
  fetchScimTokens: vi.fn(),
  fetchUnit: vi.fn(),
  scimAddress: vi.fn(),
  fetchSignInWays: vi.fn(),
}));
vi.mock('../../../../../../_api/group-role-mappings', () => api);
vi.mock('../../../../../../_api/scim-tokens', () => api);
vi.mock('../../../../../../_api/org-units', () => api);
vi.mock('../../../../../../_auth/sign-in-ways', () => api);
vi.mock('../scim-address', () => api);

const ADDRESS = 'https://lms.example.org/scim/v2';
const WAYS = { kind: 'known', password: true, providers: [] };
const BOTH: Permission[] = [...PERMISSIONS];
const ok = <T>(data: T) => ({ ok: true, data });
const list = <T>(...items: T[]) => ok({ items });

beforeEach(() => {
  Object.values(api).forEach((mock) => mock.mockReset());
  api.fetchGroupRoleMappings.mockResolvedValue(list());
  api.fetchScimTokens.mockResolvedValue(list());
  api.scimAddress.mockReturnValue(ADDRESS);
  api.fetchSignInWays.mockResolvedValue(WAYS);
});

describe('reading the sign-in settings', () => {
  it('gives the mappings, the tokens and the address for a directory', async () => {
    api.fetchGroupRoleMappings.mockResolvedValue(list(aMapping()));
    api.fetchScimTokens.mockResolvedValue(list(aToken()));
    expect(await loadSignIn(BOTH)).toEqual({
      ways: WAYS,
      mappings: {
        roles: ['it_admin', 'admin', 'author', 'manager', 'auditor'],
        rows: { kind: 'list', items: [{ ...aMapping(), unitName: null }] },
      },
      sync: { address: ADDRESS, tokens: { kind: 'list', items: [aToken()] } },
    });
    expect(api.fetchUnit).not.toHaveBeenCalled();
  });

  it('names the team a mapping gives its role over, asking once for each team', async () => {
    const scoped = aMapping({ role: 'manager', orgUnitId: UNIT_ID });
    api.fetchGroupRoleMappings.mockResolvedValue(list(scoped, { ...scoped, groupPath: '/Leads' }));
    api.fetchUnit.mockResolvedValue(ok({ name: 'Sales' }));
    const view = await loadSignIn(BOTH);
    expect(view.mappings?.rows).toMatchObject({
      items: [{ unitName: 'Sales' }, { unitName: 'Sales' }],
    });
    expect(api.fetchUnit).toHaveBeenCalledTimes(1);
  });

  it('still lists a mapping whose team could not be read', async () => {
    api.fetchGroupRoleMappings.mockResolvedValue(list(aMapping({ orgUnitId: UNIT_ID })));
    api.fetchUnit.mockResolvedValue({ ok: false, kind: 'not_found' });
    expect((await loadSignIn(BOTH)).mappings?.rows).toMatchObject({ items: [{ unitName: null }] });
  });
});

describe('what a person may not use', () => {
  it('reads no mappings for a person who may not manage roles', async () => {
    const view = await loadSignIn(['platform.manage']);
    expect(view.mappings).toBeNull();
    expect(view.sync).not.toBeNull();
    expect(api.fetchGroupRoleMappings).not.toHaveBeenCalled();
  });

  it('reads no tokens for a person who may not manage the platform', async () => {
    const view = await loadSignIn(['roles.manage', 'courses.manage']);
    expect(view.sync).toBeNull();
    expect(view.mappings?.roles).toEqual(['author']);
    expect(api.fetchScimTokens).not.toHaveBeenCalled();
  });
});

describe('when a read fails', () => {
  it('says why the mappings are missing, and still gives the tokens', async () => {
    api.fetchGroupRoleMappings.mockResolvedValue({ ok: false, kind: 'error', requestId: 'req-7' });
    api.fetchScimTokens.mockResolvedValue(list(aToken()));
    const view = await loadSignIn(BOTH);
    expect(view.mappings?.rows).toEqual({
      kind: 'problem',
      problem: { kind: 'error', requestId: 'req-7' },
    });
    expect(view.sync?.tokens).toEqual({ kind: 'list', items: [aToken()] });
  });

  it('says why the tokens are missing, and still gives the address', async () => {
    api.fetchScimTokens.mockResolvedValue({ ok: false, kind: 'unavailable', reason: 'network' });
    expect((await loadSignIn(BOTH)).sync).toEqual({
      address: ADDRESS,
      tokens: { kind: 'problem', problem: { kind: 'unavailable', reason: 'network' } },
    });
  });
});
