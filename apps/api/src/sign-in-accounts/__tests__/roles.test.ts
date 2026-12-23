import { describe, expect, it } from 'vitest';
import { adminCalls } from '../admin-api.js';
import { ensureRole } from '../roles.js';
import { tokenSource } from '../token.js';
import { ADMIN, fakeHttp, faultOf, ok, SETTINGS, tokenAnswer } from './fake-http.js';

const ID = 'u-ada';
const MAPPINGS = `${ADMIN}/users/${ID}/role-mappings/realm`;
const ROLE = { id: 'r-admin', name: 'lms-admin', composite: false };
const DEFAULTS = { id: 'r-default', name: 'default-roles-lms' };
const OTHER = { id: 'r-other', name: 'lms-admin-readonly' };

/** The calls of one test, signed in already. */
function world(...answers: Parameters<typeof fakeHttp>) {
  const fake = fakeHttp(tokenAnswer(), ...answers);
  const call = adminCalls(SETTINGS, fake.http, tokenSource(SETTINGS, fake.http));
  const asked = () => fake.asked.slice(1);
  return { call, asked, give: () => ensureRole(call, ID, 'lms-admin') };
}

describe('ensureRole', () => {
  it('gives a role the account does not hold: its own roles, the ones on offer, then the role', async () => {
    const w = world(ok([DEFAULTS]), ok([OTHER, ROLE]), ok(undefined, 204));

    expect(await w.give()).toBe('given');

    expect(w.asked().map(({ method, url }) => `${method} ${url}`)).toEqual([
      `GET ${MAPPINGS}`,
      `GET ${MAPPINGS}/available`,
      `POST ${MAPPINGS}`,
    ]);
  });

  it('sends the role by its id and name, and nothing else', async () => {
    const w = world(ok([]), ok([ROLE]), ok(undefined, 204));

    await w.give();

    expect(JSON.parse(w.asked()[2].body ?? '')).toEqual([{ id: 'r-admin', name: 'lms-admin' }]);
    expect(w.asked()[2].headers).toMatchObject({ 'content-type': 'application/json' });
  });

  it('asks for nothing more when the account holds the role already', async () => {
    const w = world(ok([DEFAULTS, ROLE]));

    expect(await w.give()).toBe('held');

    expect(w.asked()).toHaveLength(1);
  });

  it('encodes the id of the account', async () => {
    const fake = fakeHttp(tokenAnswer(), ok([ROLE]));
    const call = adminCalls(SETTINGS, fake.http, tokenSource(SETTINGS, fake.http));

    await ensureRole(call, 'a/b?c', 'lms-admin');

    expect(fake.asked[1].url).toBe(`${ADMIN}/users/a%2Fb%3Fc/role-mappings/realm`);
  });

  it.each([
    ['one whose name only holds it', [OTHER]],
    ['one in other letters', [{ id: 'r-upper', name: 'LMS-ADMIN' }]],
    ['one with no id', [{ name: 'lms-admin' }]],
    ['one whose id is not text', [{ id: 7, name: 'lms-admin' }]],
    ['none', []],
  ])(
    'gives nothing, and says the role is not there, when the offer holds %s',
    async (_what, on) => {
      const w = world(ok([]), ok(on));

      const fault = await faultOf(w.give());

      expect(fault).toMatchObject({ reason: 'no_role', step: 'role_offer' });
      expect(w.asked()).toHaveLength(2);
    },
  );

  it('does not take a role of another name as held', async () => {
    const w = world(ok([OTHER]), ok([ROLE]), ok(undefined, 204));

    expect(await w.give()).toBe('given');
  });

  it.each([
    ['reading its roles', 'roles', [ok({ error: 'unknown_error' }, 403)]],
    ['reading the offer', 'role_offer', [ok([]), ok(undefined, 500)]],
    ['giving the role', 'role', [ok([]), ok([ROLE]), ok({ error: 'HTTP 403 Forbidden' }, 403)]],
    [
      'giving a role that has gone',
      'role',
      [ok([]), ok([ROLE]), ok({ error: 'Role not found' }, 404)],
    ],
  ] as const)('is a fault that names the step when %s is refused', async (_what, step, answers) => {
    const w = world(...answers);

    const fault = await faultOf(w.give());

    expect(fault).toMatchObject({ reason: 'status', step, status: answers.at(-1)?.status });
  });

  it.each([
    ['its roles', 'roles', [ok({ roles: [] })]],
    ['its roles, with an entry that is no object', 'roles', [ok(['lms-admin'])]],
    ['the offer', 'role_offer', [ok([]), ok('<html>')]],
    ['the offer, with an entry that is no object', 'role_offer', [ok([]), ok([null])]],
  ] as const)(
    'is a fault when the answer about %s cannot be read',
    async (_what, step, answers) => {
      const fault = await faultOf(world(...answers).give());

      expect(fault).toMatchObject({ reason: 'unreadable', step });
    },
  );

  it('says nothing of the account or the role in the fault', async () => {
    const fault = await faultOf(world(ok([]), ok([])).give());

    expect(fault.message).toBe('the sign-in server offers no such role to give');
    expect(fault.cause).toBeUndefined();
  });
});
