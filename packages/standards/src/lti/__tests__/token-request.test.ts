import { describe, expect, it } from 'vitest';
import { readTokenRequest, TOKEN_ERROR_STATUS } from '../token-request.js';
import { AGS_SCOPES, CLIENT_ASSERTION_TYPE } from '../vocabulary.js';

const good = {
  grant_type: 'client_credentials',
  client_assertion_type: CLIENT_ASSERTION_TYPE,
  client_assertion: 'a.b.c',
  scope: `${AGS_SCOPES.score} ${AGS_SCOPES.lineItemReadOnly}`,
};

describe('readTokenRequest', () => {
  it('reads the assertion and the scopes asked for', () => {
    expect(readTokenRequest(good)).toEqual({
      ok: true,
      assertion: 'a.b.c',
      scopes: [AGS_SCOPES.score, AGS_SCOPES.lineItemReadOnly],
    });
  });

  it('grants the supported part of what is asked, and says so', () => {
    const result = readTokenRequest({
      ...good,
      scope: `${AGS_SCOPES.lineItem}  ${AGS_SCOPES.score} ${AGS_SCOPES.score} https://x.test/other`,
    });
    expect(result).toEqual({ ok: true, assertion: 'a.b.c', scopes: [AGS_SCOPES.score] });
  });

  it.each([
    ['another grant', { grant_type: 'authorization_code' }, 'unsupported_grant_type'],
    ['no grant', { grant_type: undefined }, 'invalid_request'],
    ['another assertion type', { client_assertion_type: 'x' }, 'invalid_client'],
    ['no assertion', { client_assertion: undefined }, 'invalid_client'],
    ['a repeated assertion', { client_assertion: ['a', 'b'] }, 'invalid_client'],
    ['no scope', { scope: undefined }, 'invalid_scope'],
    ['only scopes we do not grant', { scope: AGS_SCOPES.resultReadOnly }, 'invalid_scope'],
  ])('refuses %s', (_name, change, error) => {
    expect(readTokenRequest({ ...good, ...change })).toMatchObject({ ok: false, error });
  });

  it('answers a failed client check with 401 and the rest with 400', () => {
    expect(TOKEN_ERROR_STATUS).toEqual({
      invalid_request: 400,
      invalid_client: 401,
      unsupported_grant_type: 400,
      invalid_scope: 400,
    });
  });
});
