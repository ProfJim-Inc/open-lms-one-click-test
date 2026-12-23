import { type Request } from 'express';
import { cmi5, xapi } from '@open-lms/standards';
import { ApiError } from '../../errors.js';
import { type Caller } from './caller.js';
import { neededParameter, notValid, parameter } from './query.js';

export type Resource = cmi5.Cmi5DocumentRequest['resource'];

/** A request about a document, once the launch is known to allow it. */
export interface Asked {
  resource: Resource;
  /** The `stateId` or `profileId`. Undefined asks for the names of all. */
  id: string | undefined;
  since: Date | undefined;
}

const MAX_ID_LENGTH = 255;

const REFUSED: Record<cmi5.Cmi5DocumentRefusal, string> = {
  'method-not-allowed': 'Documents are read, written and deleted, and nothing else',
  'other-agent': 'The agent is not the learner of this launch',
  'other-activity': 'The activity is not the one that was launched',
  'other-registration': 'The registration is not that of this launch',
  'launch-data-read-only': 'Only the LMS writes the launch data',
};

function agentOf(req: Request): unknown {
  try {
    return JSON.parse(neededParameter(req, 'agent'));
  } catch (err) {
    throw err instanceof ApiError ? err : notValid('agent', 'It must be JSON');
  }
}

/** The database refuses a name with a NUL, so it is refused here as the caller's mistake. */
function idOf(req: Request, name: string): string | undefined {
  const id = parameter(req, name);
  if (id !== undefined && (id === '' || id.length > MAX_ID_LENGTH || id.includes('\0'))) {
    throw notValid(name, `It must be 1 to ${MAX_ID_LENGTH} characters`);
  }
  return id;
}

function sinceOf(req: Request): Date | undefined {
  const value = parameter(req, 'since');
  if (value === undefined) {
    return undefined;
  }
  const time = xapi.parseTimestamp(value);
  if (!time) {
    throw notValid('since', 'It must be an ISO 8601 time');
  }
  return new Date(time.epochMs);
}

const stateParameters = (req: Request, id: string | undefined) => ({
  activityId: neededParameter(req, 'activityId'),
  registration: parameter(req, 'registration'),
  stateId: id,
});

/** Reads what a request asks for, and refuses what the launch's token does not cover. */
export function askedFor(req: Request, resource: Resource, caller: Caller): Asked {
  const id = idOf(req, resource === 'state' ? 'stateId' : 'profileId');
  const { registration, grant } = caller;
  const access = cmi5.checkCmi5DocumentAccess(
    {
      resource,
      method: req.method,
      agent: agentOf(req),
      ...(resource === 'state' ? stateParameters(req, id) : { profileId: id }),
    },
    {
      activityId: grant.activityId,
      actor: registration.actor,
      registration: registration.registration,
    },
  );
  if (!access.ok) {
    throw new ApiError('forbidden', REFUSED[access.reason]);
  }
  return { resource, id, since: sinceOf(req) };
}
