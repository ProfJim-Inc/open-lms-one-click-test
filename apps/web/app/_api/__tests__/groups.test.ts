// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { aGroup, aMember, GROUP_ID, MEMBER_ID } from '../../../test/groups';
import {
  addGroupMembers,
  createGroup,
  deleteGroup,
  fetchGroup,
  fetchGroupMembers,
  fetchGroups,
  fetchGroupsOfPerson,
  removeGroupMembers,
  updateGroup,
} from '../groups';

vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined }) }));

const GROUP = aGroup();
const MEMBER = aMember();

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
const sent = (send: ReturnType<typeof answering>): [string, RequestInit] =>
  send.mock.calls[0] as unknown as [string, RequestInit];
const request = (send: ReturnType<typeof answering>): [string | undefined, string, unknown] => {
  const [url, init] = sent(send);
  return [init.method, url, init.body === undefined ? undefined : JSON.parse(String(init.body))];
};
const BASE = `http://api.test/groups/${GROUP_ID}`;

describe('the groups API: reading', () => {
  it('asks for a page of groups with the query it is given', async () => {
    const send = answering(200, { items: [GROUP], nextCursor: 'next' });
    const result = await fetchGroups('q=sales&limit=50', session(send));
    expect(request(send)).toEqual(['GET', 'http://api.test/groups?q=sales&limit=50', undefined]);
    expect(result).toEqual({ ok: true, data: { items: [GROUP], nextCursor: 'next' } });
  });

  it('asks for one group by id, kept inside its own path', async () => {
    const send = answering(200, GROUP);
    expect(await fetchGroup(GROUP_ID, session(send))).toEqual({ ok: true, data: GROUP });
    await fetchGroup('../me', session(send));
    expect(sent(send)[0]).toBe(BASE);
    expect((send.mock.calls[1] as unknown as [string])[0]).toBe('http://api.test/groups/..%2Fme');
  });

  it('asks for a page of members', async () => {
    const send = answering(200, { items: [MEMBER], nextCursor: null });
    const result = await fetchGroupMembers(GROUP_ID, 'limit=50', session(send));
    expect(request(send)).toEqual(['GET', `${BASE}/members?limit=50`, undefined]);
    expect(result).toEqual({ ok: true, data: { items: [MEMBER], nextCursor: null } });
  });

  it('asks for the groups of one person', async () => {
    const { id, name } = GROUP;
    const page = {
      items: [{ id, name, sources: ['manual'], addedAt: GROUP.createdAt }],
      nextCursor: null,
    };
    const send = answering(200, page);
    const result = await fetchGroupsOfPerson(MEMBER.id, 'limit=100', session(send));
    expect(request(send)[1]).toMatch(new RegExp(`/people/${MEMBER.id}/groups\\?limit=100$`));
    expect(result).toEqual({ ok: true, data: page });
  });

  it('says a group that is not the shape the contract promises could not be read', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const send = answering(200, { ...GROUP, memberCount: -1 });
    expect(await fetchGroup(GROUP_ID, session(send))).toMatchObject({
      ok: false,
      kind: 'unreadable',
    });
  });
});

describe('the groups API: changing', () => {
  it('creates a group', async () => {
    const send = answering(201, GROUP);
    const body = { name: 'Field sales', description: null };
    expect(await createGroup(body, session(send))).toEqual({ ok: true, data: GROUP });
    expect(request(send)).toEqual(['POST', 'http://api.test/groups', body]);
  });

  it('renames a group', async () => {
    const send = answering(200, GROUP);
    await updateGroup(GROUP_ID, { name: 'Road sales' }, session(send));
    expect(request(send)).toEqual(['PATCH', BASE, { name: 'Road sales' }]);
  });

  it('deletes a group, reading the empty answer as done', async () => {
    const send = answering(204);
    expect(await deleteGroup(GROUP_ID, session(send))).toEqual({ ok: true, data: null });
    expect(request(send)).toEqual(['DELETE', BASE, undefined]);
  });

  it('adds and removes people by id', async () => {
    const added = answering(200, { added: [MEMBER_ID], alreadyMembers: [], notAdded: [] });
    await addGroupMembers(GROUP_ID, [MEMBER_ID], session(added));
    expect(request(added)).toEqual(['POST', `${BASE}/members/add`, { personIds: [MEMBER_ID] }]);
    const removed = answering(200, { removed: [], stillMembers: [], notMembers: [MEMBER_ID] });
    const result = await removeGroupMembers(GROUP_ID, [MEMBER_ID], session(removed));
    expect(request(removed)).toEqual([
      'POST',
      `${BASE}/members/remove`,
      { personIds: [MEMBER_ID] },
    ]);
    expect(result).toEqual({
      ok: true,
      data: { removed: [], stillMembers: [], notMembers: [MEMBER_ID] },
    });
  });

  it('keeps the field a name clash is about', async () => {
    const details = [{ path: 'body.name', message: 'taken' }];
    const send = answering(409, { error: { code: 'conflict', message: 'x', details } });
    expect(await createGroup({ name: 'Field sales' }, session(send))).toEqual({
      ok: false,
      kind: 'conflict',
      paths: ['body.name'],
    });
  });
});
