import { randomBytes } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CONNECTOR_NAMES } from '@open-lms/contracts';
import { type LogEntry } from '../../../http/request-context.js';
import { loadConnectors } from '../settings.js';

const KEY = randomBytes(32).toString('base64');
let folder: string;

beforeAll(async () => {
  folder = await mkdtemp(join(tmpdir(), 'connectors-'));
});
afterAll(() => rm(folder, { recursive: true }));

async function load(env: Record<string, string>) {
  const lines: LogEntry[] = [];
  const loaded = await loadConnectors(env, (entry) => lines.push(entry));
  return { ...loaded, lines };
}

describe('the connector settings', () => {
  it.each([{}, { CONNECTORS_ENABLED: 'false' }, { CONNECTORS_ENABLED: 'TRUE' }])(
    'leave connectors off for %o, even with a key set',
    async (env) => {
      const { on, broken } = await load({ ...env, CONNECTOR_SECRETS_KEY: KEY });
      expect({ on, broken }).toEqual({ on: undefined, broken: false });
    },
  );

  it('turn them on with a key given inline or in a file', async () => {
    const file = join(folder, 'key');
    await writeFile(file, `${KEY}\n`);
    const inline = await load({ CONNECTORS_ENABLED: 'true', CONNECTOR_SECRETS_KEY: KEY });
    const fromFile = await load({ CONNECTORS_ENABLED: 'true', CONNECTOR_SECRETS_KEY_FILE: file });
    const owner = { organisationId: crypto.randomUUID(), provider: 'hubspot' };
    const sealed = inline.on?.box.seal('a', owner);
    expect(sealed && fromFile.on?.box.open(sealed, owner)).toBe('a');
  });

  it.each([
    [{}, 'CONNECTOR_SECRETS_KEY is needed'],
    [{ CONNECTOR_SECRETS_KEY: 'too-short-value' }, 'CONNECTOR_SECRETS_KEY is not 32 bytes'],
    [{ CONNECTOR_SECRETS_KEY: KEY, CONNECTOR_SECRETS_KEY_FILE: 'x' }, 'not both'],
    [{ CONNECTOR_SECRETS_KEY_FILE: '/no/such/file' }, 'cannot be read'],
    [
      { CONNECTOR_SECRETS_KEY: KEY, CONNECTOR_SECRETS_PREVIOUS_KEY: 'too-short-value' },
      'CONNECTOR_SECRETS_PREVIOUS_KEY is not 32 bytes',
    ],
  ])('stay off and name the setting to fix, never its value: %#', async (env, message) => {
    const { on, broken, lines } = await load({ CONNECTORS_ENABLED: 'true', ...env });
    expect({ on, broken }).toEqual({ on: undefined, broken: true });
    expect(lines).toEqual([{ level: 'error', msg: expect.stringContaining(message) }]);
    expect(JSON.stringify(lines)).not.toContain('too-short-value');
    expect(JSON.stringify(lines)).not.toContain(KEY);
  });

  it('know each provider by the name the admin screens use', async () => {
    const { on } = await load({
      CONNECTORS_ENABLED: 'true',
      CONNECTOR_SECRETS_KEY: KEY,
      CONNECTOR_RETURN_URL: 'https://lms.example.test/connections/return',
    });
    const names = on?.personal?.providers.map(({ id, name }) => [id, name]) ?? [];
    expect(names).not.toEqual([]);
    expect(CONNECTOR_NAMES).toMatchObject(Object.fromEntries(names));
  });

  it('let people connect their own accounts only when there is a safe return address', async () => {
    const env = { CONNECTORS_ENABLED: 'true', CONNECTOR_SECRETS_KEY: KEY };
    expect((await load(env)).on?.personal).toBeUndefined();
    const returnUrl = 'https://lms.example.test/connections/return';
    const { on } = await load({ ...env, CONNECTOR_RETURN_URL: returnUrl });
    expect(on?.personal?.returnUrl).toBe(returnUrl);
    expect(on?.personal?.providers.map(({ id }) => id)).toEqual([
      'google_drive',
      'onedrive',
      'notion',
      'google_calendar',
      'outlook_calendar',
      'jira',
      'linear',
      'github',
      'salesforce',
      'hubspot',
    ]);
    for (const bad of ['http://lms.example.test/', `${returnUrl}?a=1`, 'lms.example.test']) {
      expect(await load({ ...env, CONNECTOR_RETURN_URL: bad })).toMatchObject({ broken: true });
    }
  });
});
