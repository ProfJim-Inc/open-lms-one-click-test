// @vitest-environment node
import type { GroupRoleMapping } from '@open-lms/contracts';
import { describe, expect, it, vi } from 'vitest';
import {
  createGroupRoleMapping,
  deleteGroupRoleMapping,
  fetchGroupRoleMappings,
  updateGroupRoleMapping,
} from '../group-role-mappings';

vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined }) }));

const MAPPING_ID = '6a1f0c52-8f0e-4d5e-9a57-2f1f8f0c0a01';
const MAPPING: GroupRoleMapping = {
  id: MAPPING_ID,
  groupPath: '/LMS-Admins',
  role: 'admin',
  orgUnitId: null,
  createdAt: '2026-12-01T09:00:00.000Z',
};
const PATH = 'http://api.test/admin/group-role-mappings';

function answering(status: number, body?: unknown) {
  return vi.fn(
    async () => new Response(body === undefined ? null : JSON.stringify(body), { status }),
  );
}
const session = (send: typeof fetch) => ({
  token: 'token-abc',
  baseUrl: 'http://api.test',
  fetch: send,
});
const request = (send: ReturnType<typeof answering>): [string | undefined, string, unknown] => {
  const [url, init] = send.mock.calls[0] as unknown as [string, RequestInit];
  return [init.method, url, init.body === undefined ? undefined : JSON.parse(String(init.body))];
};

describe('the group to role mappings API', () => {
  it('asks for every mapping', async () => {
    const send = answering(200, { items: [MAPPING] });
    const result = await fetchGroupRoleMappings(session(send));
    expect(request(send)).toEqual(['GET', PATH, undefined]);
    expect(result).toEqual({ ok: true, data: { items: [MAPPING] } });
  });

  it('says a mapping that is not the shape the contract promises could not be read', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const send = answering(200, { items: [{ ...MAPPING, role: 'owner' }] });
    expect(await fetchGroupRoleMappings(session(send))).toMatchObject({
      ok: false,
      kind: 'unreadable',
    });
  });

  it('sends a new mapping as it was typed', async () => {
    const send = answering(201, MAPPING);
    const body = { groupPath: '/LMS-Admins', role: 'admin' } as const;
    expect(await createGroupRoleMapping(body, session(send))).toEqual({ ok: true, data: MAPPING });
    expect(request(send)).toEqual(['POST', PATH, body]);
  });

  it('says a group that already gives the role is a conflict', async () => {
    const send = answering(409, { error: { code: 'conflict' } });
    const body = { groupPath: '/LMS-Admins', role: 'admin' } as const;
    expect(await createGroupRoleMapping(body, session(send))).toEqual({
      ok: false,
      kind: 'conflict',
    });
  });

  it('sends only what changes, to the mapping inside its own path', async () => {
    const send = answering(200, { ...MAPPING, role: 'author' });
    const result = await updateGroupRoleMapping(MAPPING_ID, { role: 'author' }, session(send));
    expect(request(send)).toEqual(['PATCH', `${PATH}/${MAPPING_ID}`, { role: 'author' }]);
    expect(result).toMatchObject({ ok: true, data: { role: 'author' } });
    await updateGroupRoleMapping('../me', { role: 'author' }, session(send));
    expect((send.mock.calls[1] as unknown as [string])[0]).toBe(`${PATH}/..%2Fme`);
  });

  it('removes a mapping, which the API answers with no body', async () => {
    const send = answering(204);
    expect(await deleteGroupRoleMapping(MAPPING_ID, session(send))).toEqual({
      ok: true,
      data: null,
    });
    expect(request(send)).toEqual(['DELETE', `${PATH}/${MAPPING_ID}`, undefined]);
  });

  it('says a mapping that is gone was not found', async () => {
    const send = answering(404, { error: { code: 'not_found' } });
    expect(await deleteGroupRoleMapping(MAPPING_ID, session(send))).toEqual({
      ok: false,
      kind: 'not_found',
    });
  });
});
