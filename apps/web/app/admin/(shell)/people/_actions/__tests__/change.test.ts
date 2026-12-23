// @vitest-environment node
import type { Role } from '@open-lms/contracts';
import { revalidatePath } from 'next/cache';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { signedInAs } from '../../../../../../test/me';
import { aPerson, held, PERSON_ID } from '../../../../../../test/people';
import type { ApiResult } from '../../../../../_api/admin-call';
import { loadMe } from '../../../../../_api/me';
import {
  createPerson,
  fetchPerson,
  setPersonActive,
  setPersonRole,
  updatePerson,
} from '../../../../../_api/people';
import { addPerson, changePerson } from '../change';

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('../../../../../_api/me', () => ({ loadMe: vi.fn() }));
vi.mock('../../../../../_api/people', () => ({
  createPerson: vi.fn(),
  fetchPerson: vi.fn(),
  setPersonActive: vi.fn(),
  setPersonRole: vi.fn(),
  updatePerson: vi.fn(),
}));

const PERSON = aPerson();
const ok = (person = PERSON): ApiResult<typeof PERSON> => ({ ok: true, data: person });
const FORBIDDEN = { ok: false, kind: 'forbidden' } as const;
const CONFLICT = { ok: false, kind: 'conflict' } as const;
const DEACTIVATE = { kind: 'deactivate' } as const;
const give = (role: Role) => ({ kind: 'give_role', role }) as const;
const remove = (role: Role) => ({ kind: 'remove_role', role }) as const;

/** The viewer and the person as a fresh read finds them after a refusal. */
function fresh(viewerRoles: Role[], person = PERSON): void {
  vi.mocked(loadMe).mockResolvedValue(signedInAs(...viewerRoles));
  vi.mocked(fetchPerson).mockResolvedValue(ok(person));
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(setPersonActive).mockResolvedValue(ok());
  vi.mocked(setPersonRole).mockResolvedValue(ok());
  vi.mocked(updatePerson).mockResolvedValue(ok());
  fresh(['admin']);
});

describe('changing a person: what is sent', () => {
  it('deactivates', async () => {
    await changePerson(PERSON_ID, DEACTIVATE);
    expect(setPersonActive).toHaveBeenCalledWith(PERSON_ID, false);
  });

  it('reactivates', async () => {
    await changePerson(PERSON_ID, { kind: 'reactivate' });
    expect(setPersonActive).toHaveBeenCalledWith(PERSON_ID, true);
  });

  it('gives a role', async () => {
    await changePerson(PERSON_ID, give('author'));
    expect(setPersonRole).toHaveBeenCalledWith(PERSON_ID, 'author', true);
  });

  it('removes a role', async () => {
    await changePerson(PERSON_ID, remove('author'));
    expect(setPersonRole).toHaveBeenCalledWith(PERSON_ID, 'author', false);
  });

  it('sends an edit trimmed, with the email in lower case', async () => {
    const changes = { displayName: '  Farid H ', email: ' Farid@Example.org' };
    await changePerson(PERSON_ID, { kind: 'edit', changes });
    expect(updatePerson).toHaveBeenCalledWith(PERSON_ID, {
      displayName: 'Farid H',
      email: 'farid@example.org',
    });
  });

  it('reads the id in lower case, as the API does', async () => {
    await changePerson(PERSON_ID.toUpperCase(), DEACTIVATE);
    expect(setPersonActive).toHaveBeenCalledWith(PERSON_ID, false);
  });
});

describe('changing a person: input nobody should be able to send', () => {
  it.each([
    ['an id that is not an id', 'not-an-id', DEACTIVATE],
    ['an id that reaches into another path', '../me', DEACTIVATE],
    ['a role the API does not have', PERSON_ID, { kind: 'give_role', role: 'owner' }],
    ['an action that does not exist', PERSON_ID, { kind: 'delete' }],
    ['no action', PERSON_ID, null],
  ])('refuses %s without calling the API', async (_name, id, action) => {
    expect(await changePerson(id, action)).toEqual({ kind: 'failed', requestId: null });
    expect(setPersonActive).not.toHaveBeenCalled();
    expect(setPersonRole).not.toHaveBeenCalled();
  });

  it.each([
    ['a name that is empty', { displayName: '   ' }, ['displayName']],
    ['a name that is too long', { displayName: 'a'.repeat(201) }, ['displayName']],
    ['an email that is not one', { email: 'nope' }, ['email']],
    ['both wrong', { displayName: '', email: 'nope' }, ['displayName', 'email']],
  ])('names the field for %s, without calling the API', async (_name, changes, fields) => {
    const result = await changePerson(PERSON_ID, { kind: 'edit', changes });
    expect(result).toEqual({ kind: 'invalid', fields });
    expect(updatePerson).not.toHaveBeenCalled();
  });

  it('refuses an edit with a field the API does not know', async () => {
    const result = await changePerson(PERSON_ID, { kind: 'edit', changes: { status: 'active' } });
    expect(result).toEqual({ kind: 'failed', requestId: null });
  });
});

describe('changing a person: the answer', () => {
  it('hands back the fresh person when it worked', async () => {
    const after = aPerson({ status: 'deactivated' });
    vi.mocked(setPersonActive).mockResolvedValue(ok(after));
    expect(await changePerson(PERSON_ID, DEACTIVATE)).toEqual({ kind: 'done', person: after });
  });

  it('says the person is gone on 404', async () => {
    vi.mocked(setPersonActive).mockResolvedValue({ ok: false, kind: 'not_found' });
    expect(await changePerson(PERSON_ID, DEACTIVATE)).toEqual({ kind: 'gone' });
  });

  it('names the fields the API refused', async () => {
    vi.mocked(updatePerson).mockResolvedValue({
      ok: false,
      kind: 'invalid',
      paths: ['body.email'],
    });
    const result = await changePerson(PERSON_ID, { kind: 'edit', changes: { email: 'a@b.co' } });
    expect(result).toEqual({ kind: 'invalid', fields: ['email'] });
  });

  it('reports a refused input it cannot place on a field as a failure', async () => {
    vi.mocked(updatePerson).mockResolvedValue({ ok: false, kind: 'invalid', paths: ['body'] });
    const result = await changePerson(PERSON_ID, { kind: 'edit', changes: { email: 'a@b.co' } });
    expect(result).toEqual({ kind: 'failed', requestId: null });
  });

  it('says it may or may not have been saved when the API did not answer', async () => {
    vi.mocked(setPersonActive).mockResolvedValue({
      ok: false,
      kind: 'unavailable',
      reason: 'network',
    });
    expect(await changePerson(PERSON_ID, DEACTIVATE)).toEqual({ kind: 'unreachable' });
  });

  it('says it was not saved when the API could not check who is asking', async () => {
    vi.mocked(setPersonActive).mockResolvedValue({
      ok: false,
      kind: 'unavailable',
      reason: 'auth',
    });
    expect(await changePerson(PERSON_ID, DEACTIVATE)).toEqual({ kind: 'failed', requestId: null });
  });

  it('says it may or may not have been saved when a yes could not be read', async () => {
    vi.mocked(setPersonActive).mockResolvedValue({ ok: false, kind: 'unreadable', requestId: 'r' });
    expect(await changePerson(PERSON_ID, DEACTIVATE)).toEqual({ kind: 'unreachable' });
  });

  it('passes on the reference of an unexpected failure', async () => {
    vi.mocked(setPersonActive).mockResolvedValue({ ok: false, kind: 'error', requestId: 'req-1' });
    expect(await changePerson(PERSON_ID, DEACTIVATE)).toEqual({
      kind: 'failed',
      requestId: 'req-1',
    });
  });

  it.each([
    [{ ok: false, kind: 'signed_out' } as const],
    [{ ok: false, kind: 'account', state: 'deactivated' } as const],
  ])('sends the viewer back through the sign-in check for %o', async (answer) => {
    vi.mocked(setPersonActive).mockResolvedValue(answer);
    expect(await changePerson(PERSON_ID, DEACTIVATE)).toEqual({ kind: 'signed_out' });
  });
});

describe('changing a person: each refusal, with its reason and the fresh person', () => {
  it('deactivating yourself', async () => {
    const me = signedInAs('admin');
    const myself = aPerson({ id: me.kind === 'ok' ? me.me.id : '', roles: [held('admin')] });
    vi.mocked(setPersonActive).mockResolvedValue(FORBIDDEN);
    fresh(['admin'], myself);
    expect(await changePerson(myself.id, DEACTIVATE)).toEqual({
      kind: 'refused',
      reason: 'yourself',
      person: myself,
    });
  });

  it('removing your own last role that manages roles', async () => {
    const me = signedInAs('admin');
    const myself = aPerson({ id: me.kind === 'ok' ? me.me.id : '', roles: [held('admin')] });
    vi.mocked(setPersonRole).mockResolvedValue(FORBIDDEN);
    fresh(['admin'], myself);
    expect(await changePerson(myself.id, remove('admin'))).toMatchObject({
      reason: 'own_admin_role',
    });
  });

  it('changing someone who may do more than you', async () => {
    const itAdmin = aPerson({ roles: [held('it_admin')] });
    vi.mocked(setPersonActive).mockResolvedValue(FORBIDDEN);
    fresh(['admin'], itAdmin);
    expect(await changePerson(PERSON_ID, DEACTIVATE)).toEqual({
      kind: 'refused',
      reason: 'above_you',
      person: itAdmin,
    });
  });

  it('a role above your own', async () => {
    vi.mocked(setPersonRole).mockResolvedValue(FORBIDDEN);
    expect(await changePerson(PERSON_ID, give('it_admin'))).toMatchObject({
      reason: 'role_above_you',
    });
  });

  it('a permission taken away while the page was open', async () => {
    vi.mocked(setPersonActive).mockResolvedValue(FORBIDDEN);
    fresh(['manager']);
    expect(await changePerson(PERSON_ID, DEACTIVATE)).toMatchObject({ reason: 'permission_lost' });
  });

  it('the last active IT admin', async () => {
    vi.mocked(setPersonRole).mockResolvedValue(CONFLICT);
    expect(await changePerson(PERSON_ID, remove('it_admin'))).toMatchObject({
      kind: 'refused',
      reason: 'last_it_admin',
    });
  });

  it('an email already used', async () => {
    const invited = aPerson({ status: 'invited', hasSignedIn: false });
    vi.mocked(updatePerson).mockResolvedValue(CONFLICT);
    fresh(['admin'], invited);
    const result = await changePerson(PERSON_ID, { kind: 'edit', changes: { email: 'a@b.co' } });
    expect(result).toMatchObject({ reason: 'email_taken' });
  });

  it('an email fixed because the person signed in meanwhile', async () => {
    vi.mocked(updatePerson).mockResolvedValue(CONFLICT);
    fresh(['admin'], aPerson({ hasSignedIn: true }));
    const result = await changePerson(PERSON_ID, { kind: 'edit', changes: { email: 'a@b.co' } });
    expect(result).toMatchObject({ reason: 'email_fixed' });
  });

  it('the person removed between the refusal and the fresh read', async () => {
    vi.mocked(setPersonActive).mockResolvedValue(FORBIDDEN);
    vi.mocked(fetchPerson).mockResolvedValue({ ok: false, kind: 'not_found' });
    expect(await changePerson(PERSON_ID, DEACTIVATE)).toEqual({ kind: 'gone' });
  });

  it('the viewer signed out between the refusal and the fresh read', async () => {
    vi.mocked(setPersonActive).mockResolvedValue(FORBIDDEN);
    vi.mocked(loadMe).mockResolvedValue({ kind: 'signed_out' });
    expect(await changePerson(PERSON_ID, DEACTIVATE)).toEqual({ kind: 'signed_out' });
  });

  it('a refusal whose fresh read fails still says no, without a made-up reason', async () => {
    vi.mocked(setPersonActive).mockResolvedValue(FORBIDDEN);
    vi.mocked(fetchPerson).mockResolvedValue({ ok: false, kind: 'unavailable', reason: 'network' });
    expect(await changePerson(PERSON_ID, DEACTIVATE)).toEqual({
      kind: 'refused',
      reason: 'not_allowed',
      person: null,
    });
  });
});

describe('changing a person: what the browser kept', () => {
  it('is thrown away after a change, so the list shows it', async () => {
    await changePerson(PERSON_ID, DEACTIVATE);
    expect(revalidatePath).toHaveBeenCalledWith('/admin/people', 'layout');
  });

  it('is thrown away after a refusal, so the page shows the person as they are', async () => {
    vi.mocked(setPersonActive).mockResolvedValue(FORBIDDEN);
    await changePerson(PERSON_ID, DEACTIVATE);
    expect(revalidatePath).toHaveBeenCalledWith('/admin/people', 'layout');
  });

  it('is kept when no answer came, so the page and its message stay', async () => {
    vi.mocked(setPersonActive).mockResolvedValue({
      ok: false,
      kind: 'unavailable',
      reason: 'auth',
    });
    await changePerson(PERSON_ID, DEACTIVATE);
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});

describe('adding a person', () => {
  const INPUT = { displayName: ' New Person ', email: ' New@Example.org ' };
  const added = aPerson({ id: '33333333-3333-4333-8333-333333333333', status: 'invited' });

  beforeEach(() => vi.mocked(createPerson).mockResolvedValue(ok(added)));

  it('sends the name trimmed and the email in lower case', async () => {
    await addPerson(INPUT);
    expect(createPerson).toHaveBeenCalledWith({
      displayName: 'New Person',
      email: 'new@example.org',
    });
  });

  it('names the new person when it worked, and leaves the page to go to them', async () => {
    expect(await addPerson(INPUT)).toEqual({ kind: 'added', id: added.id });
  });

  it('makes the list ask again once someone is added', async () => {
    await addPerson(INPUT);
    expect(revalidatePath).toHaveBeenCalledWith('/admin/people', 'layout');
  });

  it('says the person may or may not be added when the answer could not be read', async () => {
    vi.mocked(createPerson).mockResolvedValue({ ok: false, kind: 'unreadable', requestId: 'r' });
    expect(await addPerson(INPUT)).toEqual({ kind: 'unreachable' });
  });

  it.each([
    ['no name', { displayName: '', email: 'a@b.co' }, ['displayName']],
    ['an email that is not one', { displayName: 'A', email: 'nope' }, ['email']],
    [
      'an email that is too long',
      { displayName: 'A', email: `${'a'.repeat(250)}@b.co` },
      ['email'],
    ],
    ['nothing at all', {}, ['displayName', 'email']],
  ])('names the field for %s, without calling the API', async (_name, input, fields) => {
    expect(await addPerson(input)).toEqual({ kind: 'invalid', fields });
    expect(createPerson).not.toHaveBeenCalled();
  });

  it('says the email is already used on 409', async () => {
    vi.mocked(createPerson).mockResolvedValue(CONFLICT);
    expect(await addPerson(INPUT)).toEqual({ kind: 'email_taken' });
  });

  it('names the fields the API refused', async () => {
    vi.mocked(createPerson).mockResolvedValue({
      ok: false,
      kind: 'invalid',
      paths: ['body.email', 'body.displayName'],
    });
    expect(await addPerson(INPUT)).toEqual({ kind: 'invalid', fields: ['displayName', 'email'] });
  });

  it('says so when the permission to add people is gone', async () => {
    vi.mocked(createPerson).mockResolvedValue(FORBIDDEN);
    expect(await addPerson(INPUT)).toEqual({ kind: 'refused' });
  });

  it('says it may or may not have been saved when the API did not answer', async () => {
    vi.mocked(createPerson).mockResolvedValue({
      ok: false,
      kind: 'unavailable',
      reason: 'network',
    });
    expect(await addPerson(INPUT)).toEqual({ kind: 'unreachable' });
  });

  it('says nobody was added when the API could not check who is asking', async () => {
    vi.mocked(createPerson).mockResolvedValue({ ok: false, kind: 'unavailable', reason: 'auth' });
    expect(await addPerson(INPUT)).toEqual({ kind: 'failed', requestId: null });
  });

  it('passes on the reference of an unexpected failure', async () => {
    vi.mocked(createPerson).mockResolvedValue({ ok: false, kind: 'error', requestId: 'req-2' });
    expect(await addPerson(INPUT)).toEqual({ kind: 'failed', requestId: 'req-2' });
  });

  it('sends the viewer back through the sign-in check when signed out', async () => {
    vi.mocked(createPerson).mockResolvedValue({ ok: false, kind: 'signed_out' });
    expect(await addPerson(INPUT)).toEqual({ kind: 'signed_out' });
  });
});
