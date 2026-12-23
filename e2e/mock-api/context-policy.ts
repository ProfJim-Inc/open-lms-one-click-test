// The context policy routes of the mock API: the same paths, permission, statuses and default
// deny as the real one (apps/api/src/routes/context-policy.ts). Each token has its own policies.
import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  ContextPolicyBody,
  ContextPolicyParams,
  type ContextField,
  type ContextPolicyResponse,
} from '@open-lms/contracts';
import { failure, type Answer } from './answers.ts';
import { COURSES } from './courses-data.ts';
import { permissionsNow, personaFailure, readJson, send, whoCalls } from './people.ts';

/** What a test can make these routes do for one token (see helpers/context-policy-api.ts). */
export interface PolicyControl {
  /** `lost` saves the change and then drops the connection, so no answer comes. */
  fail: 'broken' | 'forbidden' | 'lost' | null;
}

interface State {
  policies: Map<string, ContextPolicyResponse>;
  fail: PolicyControl['fail'];
}

const PATTERN = /^\/admin\/items\/([^/]+)\/context-policy$/;
const CONTROL_PATH = '/__context-policy/control';
const states = new Map<string, State>();

const stored = (itemId: string, allowedFields: ContextField[]): ContextPolicyResponse => ({
  itemId,
  allowedFields,
  updatedAt: new Date().toISOString(),
});

function stateFor(token: string): State {
  const known = states.get(token);
  if (known) {
    return known;
  }
  // One coach was given a field from a connected tool through the API; the others have no policy.
  const planner = stored(COURSES.planner, ['role', 'deals']);
  const fresh: State = { policies: new Map([[planner.itemId, planner]]), fail: null };
  states.set(token, fresh);
  return fresh;
}

const ok = (body: unknown): Answer => ({ status: 200, body });

function save(state: State, itemId: string, raw: unknown): Answer | null {
  const body = ContextPolicyBody.safeParse(raw);
  if (!body.success) {
    const details = body.error.issues.map(({ path, message }) => ({
      path: ['body', ...path].join('.'),
      message,
    }));
    return failure('validation_failed', details);
  }
  const saved = stored(itemId, body.data.allowedFields);
  state.policies.set(itemId, saved);
  return state.fail === 'lost' ? null : ok(saved);
}

async function answer(req: IncomingMessage, url: URL): Promise<Answer | null> {
  const caller = whoCalls(req);
  if ('status' in caller) {
    return personaFailure(caller);
  }
  const state = stateFor(caller.token);
  const mayManage = permissionsNow(caller.token).includes('context.manage');
  if (!mayManage || state.fail === 'forbidden') {
    return failure('forbidden');
  }
  if (state.fail === 'broken') {
    return failure('internal');
  }
  const params = ContextPolicyParams.safeParse({ itemId: PATTERN.exec(url.pathname)?.[1] });
  if (!params.success) {
    return failure('validation_failed', [{ path: 'params.itemId', message: 'mock: bad id' }]);
  }
  const { itemId } = params.data;
  if (req.method === 'PUT') {
    return save(state, itemId, await readJson(req));
  }
  return ok(state.policies.get(itemId) ?? { itemId, allowedFields: [] });
}

export const isContextPolicyPath = (pathname: string): boolean =>
  PATTERN.test(pathname) || pathname === CONTROL_PATH;

/** Answers one read or change of a policy, or one of a test's control requests. */
export async function answerContextPolicy(
  req: IncomingMessage,
  res: ServerResponse,
  url: URL,
): Promise<void> {
  if (url.pathname === CONTROL_PATH) {
    const { fail } = (await readJson(req)) as PolicyControl;
    stateFor(url.searchParams.get('token') ?? '').fail = fail;
    return send(res, ok({ status: 'ok' }));
  }
  const result = await answer(req, url);
  if (result === null) {
    req.socket.destroy();
  } else {
    send(res, result);
  }
}
