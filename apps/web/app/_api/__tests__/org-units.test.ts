// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { aChild, aHolder, aMember, aUnit } from '../../../test/org-units';
import {
  createUnit,
  deleteUnit,
  fetchManagers,
  fetchMembers,
  fetchUnit,
  fetchUnits,
  placeMember,
  removeMember,
  updateUnit,
} from '../org-units';

vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined }) }));

const TOP = aUnit();
const CHILD = aChild(TOP);

function answering(status: number, body?: unknown) {
  const text = body === undefined ? null : JSON.stringify(body);
  return vi.fn(async () => new Response(text, { status }));
}
const session = (send: typeof fetch) => ({
  token: 'token-abc',
  baseUrl: 'http://api.test',
  fetch: send,
});
const sent = (send: ReturnType<typeof answering>): [string | undefined, string, unknown] => {
  const [url, init] = send.mock.calls[0] as unknown as [string, RequestInit];
  return [init.method, url, init.body === undefined ? undefined : JSON.parse(String(init.body))];
};

describe('the organisation tree API: reading units', () => {
  it('asks for the top of the tree with no parent', async () => {
    const send = answering(200, { items: [TOP], nextCursor: null });
    const result = await fetchUnits({}, session(send));
    expect(sent(send)).toEqual(['GET', 'http://api.test/org-units?limit=25', undefined]);
    expect(result).toEqual({ ok: true, data: { items: [TOP], nextCursor: null } });
  });

  it('asks for the units under a parent, from a cursor', async () => {
    const send = answering(200, { items: [CHILD], nextCursor: 'c2' });
    await fetchUnits({ parentId: TOP.id, cursor: 'c 1/+', limit: 100 }, session(send));
    expect(sent(send)[1]).toBe(
      `http://api.test/org-units?parentId=${TOP.id}&cursor=c+1%2F%2B&limit=100`,
    );
  });

  it('sends a search as q', async () => {
    const send = answering(200, { items: [], nextCursor: null });
    await fetchUnits({ q: 'harbour & co' }, session(send));
    expect(sent(send)[1]).toBe('http://api.test/org-units?q=harbour+%26+co&limit=25');
  });

  it('reads one unit', async () => {
    const send = answering(200, CHILD);
    expect(await fetchUnit(CHILD.id, session(send))).toEqual({ ok: true, data: CHILD });
    expect(sent(send)[1]).toBe(`http://api.test/org-units/${CHILD.id}`);
  });

  it('keeps an id that is not one from reaching another path', async () => {
    const send = answering(404, { error: { code: 'not_found' } });
    await fetchUnit('../people', session(send));
    expect(sent(send)[1]).toBe('http://api.test/org-units/..%2Fpeople');
  });

  it('says a unit it cannot read is unreadable, not a unit', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const result = await fetchUnit(TOP.id, session(answering(200, { id: 'x' })));
    expect(result).toMatchObject({ ok: false, kind: 'unreadable' });
  });
});

describe('the organisation tree API: people and managers', () => {
  it('asks for the people of a unit, and of the units below when asked', async () => {
    const member = aMember();
    const send = answering(200, { items: [member], nextCursor: null });
    const result = await fetchMembers(TOP.id, { descendants: true, q: 'tom' }, session(send));
    expect(sent(send)[1]).toBe(
      `http://api.test/org-units/${TOP.id}/members?descendants=true&q=tom&limit=25`,
    );
    expect(result).toEqual({ ok: true, data: { items: [member], nextCursor: null } });
  });

  it('asks for the people of the unit alone by default', async () => {
    const send = answering(200, { items: [], nextCursor: null });
    await fetchMembers(TOP.id, { cursor: 'p2' }, session(send));
    expect(sent(send)[1]).toBe(`http://api.test/org-units/${TOP.id}/members?cursor=p2&limit=25`);
  });

  it('asks who holds a role over the unit', async () => {
    const holder = aHolder();
    const send = answering(200, { items: [holder], nextCursor: null });
    expect(await fetchManagers(TOP.id, null, session(send))).toEqual({
      ok: true,
      data: { items: [holder], nextCursor: null },
    });
    expect(sent(send)[1]).toBe(`http://api.test/org-units/${TOP.id}/roles?limit=25`);
  });
});

describe('the organisation tree API: changes', () => {
  it('adds a unit under a parent', async () => {
    const send = answering(201, CHILD);
    const body = { name: 'Harbour team', kind: 'team' as const, parentId: TOP.id };
    expect(await createUnit(body, session(send))).toEqual({ ok: true, data: CHILD });
    expect(sent(send)).toEqual(['POST', 'http://api.test/org-units', body]);
  });

  it('renames or moves a unit with only what changes', async () => {
    const send = answering(200, CHILD);
    await updateUnit(CHILD.id, { parentId: null }, session(send));
    expect(sent(send)).toEqual([
      'PATCH',
      `http://api.test/org-units/${CHILD.id}`,
      { parentId: null },
    ]);
  });

  it('deletes a unit and reads the empty answer as done', async () => {
    const send = answering(204);
    expect(await deleteUnit(CHILD.id, session(send))).toEqual({ ok: true, data: null });
    expect(sent(send)).toEqual(['DELETE', `http://api.test/org-units/${CHILD.id}`, undefined]);
  });

  it('passes on what a refused delete is about', async () => {
    const body = { error: { code: 'conflict', details: [{ path: 'members', message: 'x' }] } };
    const result = await deleteUnit(TOP.id, session(answering(409, body)));
    expect(result).toEqual({ ok: false, kind: 'conflict', paths: ['members'] });
  });
});

describe('the organisation tree API: placing people', () => {
  const PERSON = aMember().id;
  const path = `http://api.test/org-units/${CHILD.id}/members/${PERSON}`;

  it('places a person in a unit', async () => {
    const place = { orgUnitId: CHILD.id, source: 'manual', addedAt: '2026-12-01T09:00:00.000Z' };
    const send = answering(200, place);
    expect(await placeMember(CHILD.id, PERSON, session(send))).toEqual({ ok: true, data: place });
    expect(sent(send)).toEqual(['PUT', path, undefined]);
  });

  it('removes a person from a unit and reads what still keeps them there', async () => {
    const send = answering(200, { remainingSources: ['scim'] });
    expect(await removeMember(CHILD.id, PERSON, session(send))).toEqual({
      ok: true,
      data: { remainingSources: ['scim'] },
    });
    expect(sent(send)).toEqual(['DELETE', path, undefined]);
  });

  it('keeps a person id that is not one from reaching another path', async () => {
    const send = answering(404, { error: { code: 'not_found', message: 'x' } });
    await removeMember(CHILD.id, '../../people', session(send));
    expect(sent(send)[1]).toBe(`http://api.test/org-units/${CHILD.id}/members/..%2F..%2Fpeople`);
  });
});
