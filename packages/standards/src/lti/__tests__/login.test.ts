import { describe, expect, it } from 'vitest';
import { loginInitiationUrl, readAuthRequest } from '../login.js';

const registration = {
  clientId: 'client-1',
  redirectUris: ['https://tool.example.test/launch', 'https://tool.example.test/other'],
};

const good = {
  scope: 'openid',
  response_type: 'id_token',
  response_mode: 'form_post',
  prompt: 'none',
  client_id: 'client-1',
  redirect_uri: 'https://tool.example.test/launch',
  login_hint: 'subject-1',
  lti_message_hint: 'launch-1',
  nonce: 'n-0S6_WzA2Mj',
  state: 'af0ifjsldkj',
};

describe('loginInitiationUrl', () => {
  it('sends every parameter of a third-party initiated login', () => {
    const url = new URL(
      loginInitiationUrl({
        loginUrl: 'https://tool.example.test/login',
        issuer: 'https://lms.example.test',
        loginHint: 'subject-1',
        targetLinkUri: 'https://tool.example.test/launch?x=1',
        messageHint: 'launch-1',
        clientId: 'client-1',
        deploymentId: 'deployment-1',
      }),
    );
    expect(url.origin + url.pathname).toBe('https://tool.example.test/login');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      iss: 'https://lms.example.test',
      login_hint: 'subject-1',
      target_link_uri: 'https://tool.example.test/launch?x=1',
      lti_message_hint: 'launch-1',
      client_id: 'client-1',
      lti_deployment_id: 'deployment-1',
    });
  });

  it('keeps a query the login address already has, and replaces any of our names in it', () => {
    const url = new URL(
      loginInitiationUrl({
        loginUrl: 'https://tool.example.test/login?tenant=7&iss=evil',
        issuer: 'https://lms.example.test',
        loginHint: 'h',
        targetLinkUri: 'https://tool.example.test/launch',
        messageHint: 'm',
        clientId: 'c',
        deploymentId: 'd',
      }),
    );
    expect(url.searchParams.get('tenant')).toBe('7');
    expect(url.searchParams.getAll('iss')).toEqual(['https://lms.example.test']);
  });
});

describe('readAuthRequest', () => {
  it('reads a request that follows the security framework', () => {
    expect(readAuthRequest(good, registration)).toEqual({
      ok: true,
      request: {
        redirectUri: 'https://tool.example.test/launch',
        loginHint: 'subject-1',
        messageHint: 'launch-1',
        nonce: 'n-0S6_WzA2Mj',
        state: 'af0ifjsldkj',
      },
    });
  });

  it('accepts scopes beside openid and a request without state', () => {
    const { state: _state, ...rest } = good;
    const result = readAuthRequest({ ...rest, scope: 'profile openid' }, registration);
    expect(result).toMatchObject({ ok: true, request: { state: undefined } });
  });

  it('never answers to an address the tool did not register, whatever else is wrong', () => {
    for (const redirect of [
      'https://tool.example.test/launch/',
      'https://tool.example.test/launch?x=1',
      'https://TOOL.example.test/launch',
      'https://tool.example.test/lau',
      'https://evil.example.test/launch',
      undefined,
    ]) {
      const result = readAuthRequest({ ...good, scope: 'x', redirect_uri: redirect }, registration);
      expect(result).toMatchObject({ ok: false, error: 'invalid_request' });
      expect(result).not.toHaveProperty('redirectUri');
    }
  });

  it('refuses another client id without answering to its address', () => {
    const result = readAuthRequest({ ...good, client_id: 'client-2' }, registration);
    expect(result).toEqual({
      ok: false,
      error: 'unauthorized_client',
      reason: 'client_id is not the tool of this launch',
    });
  });

  it.each([
    ['scope', { scope: 'profile' }, 'invalid_scope'],
    ['scope missing', { scope: undefined }, 'invalid_scope'],
    ['a scope that only starts with openid', { scope: 'openidx' }, 'invalid_scope'],
    ['response_type', { response_type: 'code' }, 'unsupported_response_type'],
    ['response_mode', { response_mode: 'query' }, 'invalid_request'],
    ['prompt', { prompt: 'login' }, 'invalid_request'],
    ['no login_hint', { login_hint: '' }, 'invalid_request'],
    ['no lti_message_hint', { lti_message_hint: undefined }, 'invalid_request'],
    ['no nonce', { nonce: undefined }, 'invalid_request'],
    ['a long nonce', { nonce: 'n'.repeat(256) }, 'invalid_request'],
    ['a nonce with a space', { nonce: 'a b' }, 'invalid_request'],
  ])('answers %s to the registered address with the state', (_name, change, error) => {
    const result = readAuthRequest({ ...good, ...change }, registration);
    expect(result).toMatchObject({
      ok: false,
      error,
      redirectUri: 'https://tool.example.test/launch',
      state: 'af0ifjsldkj',
    });
  });

  it('treats a repeated parameter as not sent, so no value is picked by chance', () => {
    const result = readAuthRequest({ ...good, nonce: ['a', 'b'] }, registration);
    expect(result).toMatchObject({ ok: false, error: 'invalid_request' });
    const twoAddresses = readAuthRequest(
      { ...good, redirect_uri: [good.redirect_uri, 'https://evil.example.test/'] },
      registration,
    );
    expect(twoAddresses).not.toHaveProperty('redirectUri');
  });

  it('does not answer with a state it would refuse', () => {
    const result = readAuthRequest({ ...good, scope: 'x', state: 's'.repeat(2049) }, registration);
    expect(result).toMatchObject({ ok: false, redirectUri: good.redirect_uri, state: undefined });
  });
});
