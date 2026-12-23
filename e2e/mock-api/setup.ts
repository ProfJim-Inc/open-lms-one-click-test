import type { IncomingMessage, ServerResponse } from 'node:http';
import { isDeepStrictEqual } from 'node:util';
import type { CompleteSetup, Setup } from '@open-lms/contracts';
import { failure } from './answers.ts';
import { permissionsNow, readJson, send, tokenOf } from './people.ts';

const unfinished: Setup = { name: 'Example School', choices: null, completedAt: null, version: 0 };
// An organisation from before setup existed: finished, with no saved choices.
const finished: Setup = { ...unfinished, completedAt: '2026-12-01T09:00:00.000Z' };
const setups = new Map<string, Setup>();
const setupFor = (token: string): Setup =>
  setups.get(token) ?? (token.startsWith('new-admin') ? unfinished : finished);

export async function answerSetup(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const token = tokenOf(req);
  if (!permissionsNow(token).includes('platform.manage')) {
    return send(res, failure('forbidden'));
  }
  if (req.method === 'GET') {
    return send(res, { status: 200, body: setupFor(token) });
  }
  if (req.method !== 'PUT') {
    return send(res, failure('not_found'));
  }
  const { name, choices, version } = (await readJson(req)) as CompleteSetup;
  const current = setupFor(token);
  if (version !== current.version) {
    return send(res, failure('conflict'));
  }
  if (name !== current.name || !isDeepStrictEqual(choices, current.choices)) {
    setups.set(token, {
      name,
      choices,
      version: version + 1,
      completedAt: current.completedAt ?? new Date().toISOString(),
    });
  }
  send(res, { status: 200, body: setupFor(token) });
}
