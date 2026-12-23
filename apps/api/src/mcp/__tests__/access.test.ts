import { describe, expect, it, vi } from 'vitest';
import { assistantAccess, startAssistantAccess } from '../access.js';
import { PERSON } from '../../__tests__/test-app.js';
const load = async () => PERSON;
const env = {
  MCP_ENABLED: 'true',
  OIDC_ISSUER: 'https://login.example.test',
  OIDC_AUDIENCE: 'lms-web',
};
it('rejects a non-local HTTP issuer before exposing its sign-in URL', () => {
  expect(() =>
    assistantAccess(
      {
        ...env,
        MCP_RESOURCE_URL: 'https://learn.example.test/mcp',
        OIDC_ISSUER: 'http://issuer.example.test',
      },
      load,
    ),
  ).toThrow(/OIDC_ISSUER/);
});

it('needs no assistant settings when off', () => expect(assistantAccess({}, load)).toBeUndefined());
it.each([
  '',
  'http://app.example.test/mcp',
  'https://app.example.test/other',
  'https://app.example.test/mcp?key=x',
  'https://name@app.example.test/mcp',
])('rejects an invalid resource %#', (url) => {
  expect(() => assistantAccess({ ...env, MCP_RESOURCE_URL: url }, load)).toThrow(
    /MCP_RESOURCE_URL/,
  );
});

describe('startAssistantAccess', () => {
  const resource = 'https://learn.example.test/mcp';
  const STAYS_OFF = '. The MCP endpoint stays off until then.';

  it('hands back the access and logs nothing when the settings are good', () => {
    const logError = vi.fn();
    const started = startAssistantAccess({ ...env, MCP_RESOURCE_URL: resource }, load, logError);
    expect(started.broken).toBe(false);
    expect(started.access).toMatchObject({ resource, issuer: env.OIDC_ISSUER });
    expect(logError).not.toHaveBeenCalled();
  });

  it('is off, not broken, and logs nothing when MCP is not enabled', () => {
    const logError = vi.fn();
    expect(startAssistantAccess({}, load, logError)).toEqual({ access: undefined, broken: false });
    expect(logError).not.toHaveBeenCalled();
  });

  it.each([
    [
      'MCP_RESOURCE_URL is missing after an upgrade',
      env,
      'Set MCP_RESOURCE_URL to the public HTTPS URL ending in /mcp',
    ],
    [
      'OIDC_ISSUER is left to discovery',
      {
        ...env,
        MCP_RESOURCE_URL: resource,
        OIDC_ISSUER: '',
        OIDC_JWKS_URL: 'http://auth:8080/realms/lms/protocol/openid-connect/certs',
      },
      'MCP needs OIDC_ISSUER set explicitly; an issuer discovered at start-up is not advertised to assistants',
    ],
    [
      'the resource is also the web audience',
      { ...env, MCP_RESOURCE_URL: resource, OIDC_AUDIENCE: resource },
      'MCP needs OIDC_ISSUER and a distinct web OIDC_AUDIENCE',
    ],
  ])(
    'keeps the API up with /mcp off when %s, in one line that names the setting',
    (_case, bad, line) => {
      const logError = vi.fn();
      expect(startAssistantAccess(bad, load, logError)).toEqual({ broken: true });
      expect(logError).toHaveBeenCalledTimes(1);
      expect(logError).toHaveBeenCalledWith(line + STAYS_OFF);
    },
  );
});
