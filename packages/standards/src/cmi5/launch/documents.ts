import { LAUNCH_DATA_STATE_ID } from '../vocabulary.js';
import { type Cmi5Actor, sameCmi5Actor } from './actor.js';

/** A State or Agent Profile API request an AU makes with its token, its parameters already parsed. */
export interface Cmi5DocumentRequest {
  resource: 'state' | 'agentProfile';
  method: string;
  /** The `agent` parameter, parsed from JSON. */
  agent: unknown;
  activityId?: string;
  registration?: string;
  /** Absent for a request about every state document of the activity and agent. */
  stateId?: string;
  profileId?: string;
}

/** What the token was issued for: the launch's activity, actor and registration. */
export interface Cmi5DocumentScope {
  activityId: string;
  actor: Cmi5Actor;
  registration: string;
}

export type Cmi5DocumentRefusal =
  | 'method-not-allowed'
  | 'other-agent'
  | 'other-activity'
  | 'other-registration'
  | 'launch-data-read-only';

export type Cmi5DocumentAccess =
  { ok: true } | { ok: false; status: 403 | 405; reason: Cmi5DocumentRefusal };

const METHODS = new Set(['GET', 'HEAD', 'PUT', 'POST', 'DELETE']);
const READS = new Set(['GET', 'HEAD']);
const ALLOWED: Cmi5DocumentAccess = { ok: true };

function forbidden(reason: Cmi5DocumentRefusal): Cmi5DocumentAccess {
  return { ok: false, status: 403, reason };
}

function checkState(
  request: Cmi5DocumentRequest,
  method: string,
  scope: Cmi5DocumentScope,
): Cmi5DocumentAccess {
  if (request.activityId !== scope.activityId) {
    return forbidden('other-activity');
  }
  if (
    request.registration !== undefined &&
    request.registration.toLowerCase() !== scope.registration.toLowerCase()
  ) {
    return forbidden('other-registration');
  }
  if (READS.has(method)) {
    return ALLOWED;
  }
  // A DELETE without a stateId removes every document, LMS.LaunchData included.
  const launchData =
    request.stateId === LAUNCH_DATA_STATE_ID ||
    (method === 'DELETE' && request.stateId === undefined);
  return launchData ? forbidden('launch-data-read-only') : ALLOWED;
}

/**
 * Whether an AU's token lets it make this document request: only the launch's own agent, activity and
 * registration (10.1, 11.0), and never a change to LMS.LaunchData (10.2.1). The LMS may also refuse a
 * learner preferences write it chooses to ignore (11.0); that choice is the caller's.
 */
export function checkCmi5DocumentAccess(
  request: Cmi5DocumentRequest,
  scope: Cmi5DocumentScope,
): Cmi5DocumentAccess {
  const method = request.method.toUpperCase();
  if (!METHODS.has(method)) {
    return { ok: false, status: 405, reason: 'method-not-allowed' };
  }
  if (!sameCmi5Actor(request.agent, scope.actor)) {
    return forbidden('other-agent');
  }
  return request.resource === 'state' ? checkState(request, method, scope) : ALLOWED;
}
