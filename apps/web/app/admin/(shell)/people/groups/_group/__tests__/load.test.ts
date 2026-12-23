// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { aGroup, aMember, GROUP_ID } from '../../../../../../../test/groups';
import { loadGroupView } from '../load';

const api = vi.hoisted(() => ({ loadGroup: vi.fn(), fetchGroupMembers: vi.fn() }));
vi.mock('../../../../../../_api/groups', () => api);

const FIRST = { q: null, after: null };

beforeEach(() => {
  api.loadGroup.mockReset().mockResolvedValue({ ok: true, data: aGroup() });
  api.fetchGroupMembers
    .mockReset()
    .mockResolvedValue({ ok: true, data: { items: [aMember()], nextCursor: 'c2' } });
});

describe('loading a group', () => {
  it('hands back the group and one page of its members', async () => {
    const view = await loadGroupView(GROUP_ID, { q: 'lena', after: null });
    expect(api.fetchGroupMembers).toHaveBeenCalledWith(GROUP_ID, 'q=lena&limit=50');
    expect(view).toMatchObject({
      kind: 'group',
      group: { name: 'Field sales' },
      members: { kind: 'rows', rows: [{ name: 'Lena Okafor', sources: ['manual'] }], next: 'c2' },
    });
  });

  it('asks nothing for an address that is not an id', async () => {
    expect(await loadGroupView('not-an-id', FIRST)).toEqual({ kind: 'missing' });
    expect(api.loadGroup).not.toHaveBeenCalled();
  });

  it('says a group that is not there is missing', async () => {
    api.loadGroup.mockResolvedValue({ ok: false, kind: 'not_found' });
    api.fetchGroupMembers.mockResolvedValue({ ok: false, kind: 'not_found' });
    expect(await loadGroupView(GROUP_ID, FIRST)).toEqual({ kind: 'missing' });
  });

  it('still shows the group when only its members could not be loaded', async () => {
    api.fetchGroupMembers.mockResolvedValue({ ok: false, kind: 'unavailable', reason: 'network' });
    expect(await loadGroupView(GROUP_ID, FIRST)).toMatchObject({
      kind: 'group',
      members: { kind: 'problem', problem: { kind: 'unavailable', reason: 'network' } },
    });
  });
});
