// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { aListedPerson, aPerson } from '../../../test/people';
import {
  createPerson,
  fetchPeople,
  fetchPerson,
  setPersonActive,
  setPersonRole,
  updatePerson,
} from '../people';

vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined }) }));

const PERSON = aPerson();
const ID = PERSON.id;

function answering(status: number, body: unknown) {
  return vi.fn(async () => new Response(JSON.stringify(body), { status }));
}
const session = (send: typeof fetch) => ({
  token: 'token-abc',
  baseUrl: 'http://api.test',
  fetch: send,
});
const sent = (send: ReturnType<typeof answering>): [string, RequestInit] =>
  send.mock.calls[0] as unknown as [string, RequestInit];
const request = (send: ReturnType<typeof answering>): [string | undefined, string] => {
  const [url, init] = sent(send);
  return [init.method, url];
};

describe('the people API: reading', () => {
  it('asks for a page of people with the query it is given', async () => {
    const items = [aListedPerson()];
    const send = answering(200, { items, nextCursor: 'next' });
    const result = await fetchPeople('q=rao&limit=50', session(send));
    expect(request(send)).toEqual(['GET', 'http://api.test/people?q=rao&limit=50']);
    expect(result).toEqual({ ok: true, data: { items, nextCursor: 'next' } });
  });

  it('says a page that is not the shape the contract promises could not be read', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const send = answering(200, {
      items: [{ ...aListedPerson(), status: 'frozen' }],
      nextCursor: null,
    });
    expect(await fetchPeople('limit=50', session(send))).toMatchObject({
      ok: false,
      kind: 'unreadable',
    });
  });

  it('asks for one person by id', async () => {
    const send = answering(200, PERSON);
    const result = await fetchPerson(ID, session(send));
    expect(request(send)).toEqual(['GET', `http://api.test/people/${ID}`]);
    expect(result).toEqual({ ok: true, data: PERSON });
  });

  it('keeps an id from reaching into another path', async () => {
    const send = answering(404, { error: { code: 'not_found', message: 'x', requestId: 'r' } });
    await fetchPerson('../me', session(send));
    expect(sent(send)[0]).toBe('http://api.test/people/..%2Fme');
  });
});

describe('the people API: changes', () => {
  it('adds a person with their name and email', async () => {
    const send = answering(201, PERSON);
    const body = { email: 'new@example.org', displayName: 'New Person' };
    const result = await createPerson(body, session(send));
    expect(request(send)).toEqual(['POST', 'http://api.test/people']);
    expect(sent(send)[1].body).toBe(JSON.stringify(body));
    expect(result).toEqual({ ok: true, data: PERSON });
  });

  it('sends only the fields that change', async () => {
    const send = answering(200, PERSON);
    await updatePerson(ID, { displayName: 'Renamed' }, session(send));
    expect(request(send)).toEqual(['PATCH', `http://api.test/people/${ID}`]);
    expect(sent(send)[1].body).toBe('{"displayName":"Renamed"}');
  });

  it.each([
    [false, 'deactivate'],
    [true, 'reactivate'],
  ])('turns an account on or off (active %s)', async (active, verb) => {
    const send = answering(200, PERSON);
    await setPersonActive(ID, active, session(send));
    expect(request(send)).toEqual(['POST', `http://api.test/people/${ID}/${verb}`]);
    expect(sent(send)[1].body).toBeUndefined();
  });

  it.each([
    [true, 'PUT'],
    [false, 'DELETE'],
  ])('gives or removes a role (held %s)', async (held, method) => {
    const send = answering(200, PERSON);
    await setPersonRole(ID, 'author', held, session(send));
    expect(request(send)).toEqual([method, `http://api.test/people/${ID}/roles/author`]);
  });

  it('hands back the fresh person after a change', async () => {
    const fresh = aPerson({ status: 'deactivated' });
    const result = await setPersonActive(ID, false, session(answering(200, fresh)));
    expect(result).toEqual({ ok: true, data: fresh });
  });

  it('reports a refusal by kind', async () => {
    const send = answering(409, { error: { code: 'conflict', message: 'x', requestId: 'r' } });
    expect(await setPersonActive(ID, false, session(send))).toEqual({
      ok: false,
      kind: 'conflict',
    });
  });
});
