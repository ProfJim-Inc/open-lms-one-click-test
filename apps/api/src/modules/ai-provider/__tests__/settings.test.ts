import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { type LogEntry } from '../../../http/request-context.js';
import { secretBox } from '../../secrets/secret-box.js';
import { loadAiProviders, ownerOf } from '../settings.js';

const KEY = randomBytes(32).toString('base64');

async function load(env: Record<string, string>) {
  const lines: LogEntry[] = [];
  const loaded = await loadAiProviders(env, (entry) => lines.push(entry));
  return { ...loaded, lines };
}

describe('the AI provider settings of an install', () => {
  it('are ready with the install key alone, whether or not connectors are on', async () => {
    const env = { CONNECTOR_SECRETS_KEY: KEY, CONTEXT_INSTALL_MODE: 'connected' };
    expect(await load(env)).toMatchObject({ status: 'ready', lines: [] });
    expect(await load({ ...env, CONNECTORS_ENABLED: 'false' })).toMatchObject({ status: 'ready' });
  });

  it('say that no key is set', async () => {
    const { status, box } = await load({ CONTEXT_INSTALL_MODE: 'connected' });
    expect({ status, box }).toEqual({ status: 'no_install_key', box: undefined });
  });

  it.each([{}, { CONTEXT_INSTALL_MODE: 'internal-only' }, { CONTEXT_INSTALL_MODE: 'Connected' }])(
    'keep an install internal for %o',
    async (env) => {
      expect(await load({ ...env, CONNECTOR_SECRETS_KEY: KEY })).toMatchObject({
        status: 'internal_only',
      });
    },
  );

  it('name the setting to fix, never its value', async () => {
    const { status, lines } = await load({ CONNECTOR_SECRETS_KEY: 'too-short-value' });
    expect(status).toBe('bad_install_key');
    expect(lines).toEqual([
      { level: 'error', msg: expect.stringContaining('CONNECTOR_SECRETS_KEY is not 32 bytes') },
    ]);
    expect(JSON.stringify(lines)).not.toContain('too-short-value');
  });
});

it('seals an AI key so that it does not open as a connector key, nor the reverse', () => {
  const box = secretBox(randomBytes(32));
  const connector = { organisationId: crypto.randomUUID(), provider: 'openai' };
  const ai = ownerOf({ ...connector, endpoint: null });
  expect(box.open(box.seal('test-key-0001', ai), ai)).toBe('test-key-0001');
  expect(box.open(box.seal('test-key-0001', ai), connector)).toBeUndefined();
  expect(box.open(box.seal('test-key-0001', connector), ai)).toBeUndefined();
});
