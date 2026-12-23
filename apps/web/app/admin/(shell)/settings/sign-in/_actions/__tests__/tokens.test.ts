// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { aToken, TOKEN_ID } from '../../../../../../../test/sign-in';
import type * as ScimTokens from '../../../../../../_api/scim-tokens';
import { createToken, revokeToken } from '../tokens';

const api = vi.hoisted(() => ({
  createScimToken: vi.fn(),
  revokeScimToken: vi.fn(),
  revalidatePath: vi.fn(),
}));
vi.mock('../../../../../../_api/scim-tokens', async (original) => ({
  ...(await original<typeof ScimTokens>()),
  createScimToken: api.createScimToken,
  revokeScimToken: api.revokeScimToken,
}));
vi.mock('next/cache', () => ({ revalidatePath: api.revalidatePath }));
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined }) }));

const PAGE = '/admin/settings/sign-in';
const SECRET = 'scim_secret-value';
const ok = <T>(data: T) => ({ ok: true, data });
const no = (kind: string, more: object = {}) => ({ ok: false, kind, ...more });
const refused = (reason: string, requestId: string | null = null) => ({
  kind: 'refused',
  reason,
  requestId,
});
const logs = (['info', 'warn', 'error'] as const).map((level) =>
  vi.spyOn(console, level).mockImplementation(() => undefined),
);
const logged = (): string => JSON.stringify(logs.map((log) => log.mock.calls));

beforeEach(() => {
  Object.values(api).forEach((mock) => mock.mockReset());
  logs.forEach((log) => log.mockClear());
});

describe('making a sync token', () => {
  it('gives the secret back once, with the id it belongs to', async () => {
    api.createScimToken.mockResolvedValue(ok({ ...aToken(), token: SECRET }));
    expect(await createToken({ label: ' Directory sync ' })).toEqual({
      kind: 'created',
      id: TOKEN_ID,
      token: SECRET,
    });
    expect(api.createScimToken).toHaveBeenCalledWith({ label: 'Directory sync' });
    expect(api.revalidatePath).toHaveBeenCalledWith(PAGE);
  });

  it('logs which token was made, and never its secret or its name', async () => {
    api.createScimToken.mockResolvedValue(ok({ ...aToken(), token: SECRET }));
    await createToken({ label: 'Directory sync' });
    expect(logged()).toContain(TOKEN_ID);
    expect(logged()).not.toContain(SECRET);
    expect(logged()).not.toContain('Directory sync');
  });

  it('makes a token with no name when none was typed', async () => {
    api.createScimToken.mockResolvedValue(ok({ ...aToken({ label: null }), token: SECRET }));
    await createToken({ label: '   ' });
    expect(api.createScimToken).toHaveBeenCalledWith({});
  });

  it.each([[{ label: 'x'.repeat(201) }], [{ label: 'a\u0007b' }], [{ label: 7 }], [null]])(
    'says the name is wrong before asking the API: %j',
    async (input) => {
      expect(await createToken(input)).toEqual({ kind: 'invalid' });
      expect(api.createScimToken).not.toHaveBeenCalled();
    },
  );

  it.each([
    ['invalid', { paths: ['body.label'] }, { kind: 'invalid' }],
    ['forbidden', {}, refused('not_allowed')],
    ['unavailable', { reason: 'network' }, refused('unreachable')],
    ['unreadable', { requestId: null }, refused('unreachable')],
    ['signed_out', {}, refused('signed_out')],
    ['error', { requestId: 'req-7' }, refused('failed', 'req-7')],
  ])('turns %s into what to say', async (kind, more, result) => {
    api.createScimToken.mockResolvedValue(no(kind, more));
    expect(await createToken({ label: 'Directory sync' })).toEqual(result);
  });

  it('shows the page fresh only when access was taken away', async () => {
    api.createScimToken.mockResolvedValueOnce(no('unavailable', { reason: 'network' }));
    await createToken({ label: 'Directory sync' });
    expect(api.revalidatePath).not.toHaveBeenCalled();
    api.createScimToken.mockResolvedValueOnce(no('forbidden'));
    await createToken({ label: 'Directory sync' });
    expect(api.revalidatePath).toHaveBeenCalledWith(PAGE);
  });
});

describe('revoking a sync token', () => {
  it('revokes it and shows the page fresh', async () => {
    api.revokeScimToken.mockResolvedValue(ok(null));
    expect(await revokeToken(TOKEN_ID)).toEqual({ kind: 'revoked' });
    expect(api.revokeScimToken).toHaveBeenCalledWith(TOKEN_ID);
    expect(api.revalidatePath).toHaveBeenCalledWith(PAGE);
    expect(logged()).toContain(TOKEN_ID);
  });

  it('asks the API for nothing when the id is not one', async () => {
    expect(await revokeToken('../me')).toEqual(refused('failed'));
    expect(api.revokeScimToken).not.toHaveBeenCalled();
  });

  it('shows the page fresh when the token is already gone', async () => {
    api.revokeScimToken.mockResolvedValue(no('not_found'));
    expect(await revokeToken(TOKEN_ID)).toEqual(refused('gone'));
    expect(api.revalidatePath).toHaveBeenCalledWith(PAGE);
  });
});
