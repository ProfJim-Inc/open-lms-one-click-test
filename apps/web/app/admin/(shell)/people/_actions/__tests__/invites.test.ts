// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { aPerson, PERSON_ID } from '../../../../../../test/people';
import { cancelInvite, invitePeople, resendInvite } from '../invites';

const api = vi.hoisted(() => ({
  sendInvites: vi.fn(),
  resendInvite: vi.fn(),
  cancelInvite: vi.fn(),
  fetchPerson: vi.fn(),
  revalidatePath: vi.fn(),
}));
vi.mock('../../../../../_api/invites', () => ({
  sendInvites: api.sendInvites,
  resendInvite: api.resendInvite,
  cancelInvite: api.cancelInvite,
}));
vi.mock('../../../../../_api/people', () => ({ fetchPerson: api.fetchPerson }));
vi.mock('next/cache', () => ({ revalidatePath: api.revalidatePath }));
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined }) }));

const UNIT_ID = 'aaaaaaaa-0000-4000-8000-000000000005';
const SENT_AT = '2026-12-21T10:00:00.000Z';
const NEXT_AT = '2026-12-21T10:01:00.000Z';
const LINK = 'https://lms.test/invite/one-time-part';
const ANA = 'ana@example.com';
const ok = <T>(data: T) => ({ ok: true, data });
const no = (kind: string, more: object = {}) => ({ ok: false, kind, ...more });
const refused = (reason: string, requestId: string | null = null) => ({
  kind: 'refused',
  reason,
  requestId,
});
const asked = (more: object = {}) => ({ emails: [ANA], role: null, unitId: null, ...more });
const invited = { email: ANA, outcome: 'invited', personId: PERSON_ID, mail: 'sent' };
const logs = (['info', 'warn', 'error'] as const).map((level) =>
  vi.spyOn(console, level).mockImplementation(() => undefined),
);
const logged = (): string => JSON.stringify(logs.map((log) => log.mock.calls));
const freshPeople = (): void =>
  expect(api.revalidatePath).toHaveBeenCalledWith('/admin/people', 'layout');

beforeEach(() => {
  Object.values(api).forEach((mock) => mock.mockReset());
  logs.forEach((log) => log.mockClear());
});

describe('inviting people', () => {
  it('sends the addresses alone for learners, and gives every outcome back', async () => {
    const results = [invited, { email: 'x', outcome: 'invalid' }];
    api.sendInvites.mockResolvedValue(ok({ results }));
    expect(await invitePeople(asked({ emails: [ANA, 'x'] }))).toEqual({ kind: 'sent', results });
    expect(api.sendInvites).toHaveBeenCalledWith({ emails: [ANA, 'x'] });
    freshPeople();
  });

  it('says so when the install made sign-in accounts for them, and nothing when it did not', async () => {
    const results = [invited];
    api.sendInvites.mockResolvedValue(ok({ results, makesAccounts: true }));
    expect(await invitePeople(asked())).toEqual({ kind: 'sent', results, makesAccounts: true });
    api.sendInvites.mockResolvedValue(ok({ results, makesAccounts: false }));
    expect(await invitePeople(asked())).toEqual({ kind: 'sent', results });
  });

  it('sends the role and the team when they were chosen', async () => {
    api.sendInvites.mockResolvedValue(ok({ results: [invited] }));
    await invitePeople(asked({ role: 'manager', unitId: UNIT_ID.toUpperCase() }));
    expect(api.sendInvites).toHaveBeenCalledWith({
      emails: [ANA],
      role: 'manager',
      unitId: UNIT_ID,
    });
  });

  it('logs how many of each outcome, and never an address or a link', async () => {
    const results = [
      { ...invited, mail: 'not_configured', link: LINK },
      { email: 'ben@example.com', outcome: 'already_member', personId: PERSON_ID },
    ];
    api.sendInvites.mockResolvedValue(ok({ results }));
    await invitePeople(asked({ emails: [ANA, 'ben@example.com'] }));
    expect(logged()).toContain('invited 1, already members 1, not valid 0');
    expect(logged()).not.toContain(ANA);
    expect(logged()).not.toContain('ben@');
    expect(logged()).not.toContain(LINK);
  });

  it.each([
    ['no addresses', asked({ emails: [] }), ['emails']],
    ['101 addresses', asked({ emails: Array(101).fill(ANA) }), ['emails']],
    ['an entry longer than any address', asked({ emails: ['a'.repeat(1001)] }), ['emails']],
    ['a role outside the list', asked({ role: 'owner' }), ['role']],
    ['a team id that is not an id', asked({ unitId: 'sales' }), ['unitId']],
    ['two wrong fields', asked({ emails: [], unitId: 'sales' }), ['emails', 'unitId']],
  ])('names the field for %s before asking the API', async (_what, input, fields) => {
    expect(await invitePeople(input)).toEqual({ kind: 'invalid', fields });
    expect(api.sendInvites).not.toHaveBeenCalled();
  });

  it.each([[null], ['ana@example.com'], [{ emails: ANA }], [{ emails: [ANA], more: 1 }]])(
    'refuses input that is not the form: %j',
    async (input) => {
      expect(await invitePeople(input)).toEqual(refused('failed'));
      expect(api.sendInvites).not.toHaveBeenCalled();
    },
  );

  it.each([
    ['invalid', { paths: ['body.emails.3'] }, { kind: 'invalid', fields: ['emails'] }],
    ['invalid', { paths: ['body.unitId'] }, { kind: 'invalid', fields: ['unitId'] }],
    [
      'invalid',
      { paths: ['body.role', 'body.emails'] },
      { kind: 'invalid', fields: ['emails', 'role'] },
    ],
    ['invalid', { paths: ['query.cursor'] }, refused('failed')],
    ['invalid', { paths: [] }, refused('failed')],
    ['forbidden', {}, refused('not_allowed')],
    ['not_found', {}, refused('team_gone')],
    ['conflict', {}, refused('failed')],
    ['conflict', { paths: ['webAddress'] }, refused('no_web_address')],
    ['unavailable', { reason: 'network' }, refused('unreachable')],
    ['unavailable', { reason: 'auth' }, refused('failed')],
    ['unreadable', { requestId: null }, refused('unreachable')],
    ['signed_out', {}, refused('signed_out')],
    ['account', { state: 'deactivated' }, refused('signed_out')],
    ['too_broad', {}, refused('failed')],
    ['error', { requestId: 'req-7' }, refused('failed', 'req-7')],
  ])('turns %s %j into what to say', async (kind, more, result) => {
    api.sendInvites.mockResolvedValue(no(kind, more));
    expect(await invitePeople(asked())).toEqual(result);
  });

  it('shows the list fresh when no clear answer came: some invites may have been made', async () => {
    api.sendInvites.mockResolvedValueOnce(no('unavailable', { reason: 'network' }));
    await invitePeople(asked());
    freshPeople();
  });

  it('shows the list fresh only when something changed, or access did', async () => {
    api.sendInvites.mockResolvedValueOnce(no('error', { requestId: null }));
    await invitePeople(asked());
    expect(api.revalidatePath).not.toHaveBeenCalled();
    api.sendInvites.mockResolvedValueOnce(no('forbidden'));
    await invitePeople(asked());
    freshPeople();
  });
});

describe('sending an invite again', () => {
  const answer = { mail: 'sent', sentAt: SENT_AT, nextResendAt: NEXT_AT };

  it('says how the new mail went and when the next one is allowed', async () => {
    api.resendInvite.mockResolvedValue(ok(answer));
    expect(await resendInvite(PERSON_ID)).toEqual({
      kind: 'resent',
      mail: 'sent',
      link: null,
      nextResendAt: NEXT_AT,
    });
    expect(api.resendInvite).toHaveBeenCalledWith(PERSON_ID);
    freshPeople();
  });

  it('answers the same whether or not the install makes sign-in accounts', async () => {
    api.resendInvite.mockResolvedValue(ok(answer));
    const plain = await resendInvite(PERSON_ID);
    api.resendInvite.mockResolvedValue(ok({ ...answer, makesAccounts: true }));
    expect(await resendInvite(PERSON_ID)).toEqual(plain);
  });

  it('gives the link to copy when no mail went out, and never logs it', async () => {
    api.resendInvite.mockResolvedValue(ok({ ...answer, mail: 'not_configured', link: LINK }));
    expect(await resendInvite(PERSON_ID)).toMatchObject({ mail: 'not_configured', link: LINK });
    expect(logged()).toContain(PERSON_ID);
    expect(logged()).not.toContain(LINK);
  });

  it('says until when to wait, worked out from the invite as it is now', async () => {
    api.resendInvite.mockResolvedValue(no('too_soon'));
    api.fetchPerson.mockResolvedValue(
      ok(
        aPerson({
          status: 'invited',
          invite: { sentAt: SENT_AT, expiresAt: NEXT_AT, sendCount: 2, mail: 'sent' },
        }),
      ),
    );
    expect(await resendInvite(PERSON_ID)).toEqual({ kind: 'wait', until: NEXT_AT });
    expect(api.revalidatePath).not.toHaveBeenCalled();
  });

  it.each([
    ['the person could not be read', no('unavailable', { reason: 'network' })],
    ['the person holds no invite any more', ok(aPerson())],
  ])('says to wait without a time when %s', async (_what, person) => {
    api.resendInvite.mockResolvedValue(no('too_soon'));
    api.fetchPerson.mockResolvedValue(person);
    expect(await resendInvite(PERSON_ID)).toEqual({ kind: 'wait', until: null });
  });

  it.each([
    ['conflict', {}, refused('not_invited')],
    ['conflict', { paths: ['webAddress'] }, refused('no_web_address')],
    ['not_found', {}, refused('gone')],
    ['forbidden', {}, refused('not_allowed')],
    ['invalid', { paths: ['params.id'] }, refused('failed')],
    ['unavailable', { reason: 'network' }, refused('unreachable')],
    ['unreadable', { requestId: null }, refused('unreachable')],
    ['signed_out', {}, refused('signed_out')],
    ['error', { requestId: 'req-7' }, refused('failed', 'req-7')],
  ])('turns %s into what to say', async (kind, more, result) => {
    api.resendInvite.mockResolvedValue(no(kind, more));
    expect(await resendInvite(PERSON_ID)).toEqual(result);
  });

  it('asks the API for nothing when the id is not one', async () => {
    expect(await resendInvite('../me')).toEqual(refused('failed'));
    expect(api.resendInvite).not.toHaveBeenCalled();
  });
});

describe('cancelling an invite', () => {
  it('cancels it and shows the people fresh', async () => {
    api.cancelInvite.mockResolvedValue(ok(aPerson({ status: 'deactivated' })));
    expect(await cancelInvite(PERSON_ID)).toEqual({ kind: 'cancelled' });
    expect(api.cancelInvite).toHaveBeenCalledWith(PERSON_ID);
    expect(logged()).toContain(PERSON_ID);
    freshPeople();
  });

  it.each([
    ['conflict', {}, refused('not_invited')],
    ['not_found', {}, refused('gone')],
    ['forbidden', {}, refused('not_allowed')],
    ['unavailable', { reason: 'network' }, refused('unreachable')],
    ['signed_out', {}, refused('signed_out')],
    ['error', { requestId: 'req-7' }, refused('failed', 'req-7')],
  ])('turns %s into what to say', async (kind, more, result) => {
    api.cancelInvite.mockResolvedValue(no(kind, more));
    expect(await cancelInvite(PERSON_ID)).toEqual(result);
  });

  it.each([
    ['conflict', true],
    ['not_found', true],
    ['forbidden', true],
    // No clear answer: it may have been done, so the page is read again.
    ['unavailable', true],
    ['too_broad', false],
  ])('after %s, shows the people fresh: %s', async (kind, fresh) => {
    api.cancelInvite.mockResolvedValue(no(kind, { reason: 'network' }));
    await cancelInvite(PERSON_ID);
    expect(api.revalidatePath.mock.calls.length > 0).toBe(fresh);
  });

  it('asks the API for nothing when the id is not one', async () => {
    expect(await cancelInvite(7)).toEqual(refused('failed'));
    expect(api.cancelInvite).not.toHaveBeenCalled();
  });
});
