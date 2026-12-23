import { parseTimestamp } from '../../xapi/formats/timestamp.js';
import { type Statement } from '../../xapi/statement/types.js';
import {
  CMI5_CATEGORY,
  CMI5_EXTENSIONS,
  CMI5_VERBS,
  type Cmi5Verb,
  MOVE_ON_CATEGORY,
} from '../vocabulary.js';
import { type Cmi5Registration, type Cmi5Session } from './types.js';

const VERB_NAMES = new Map<string, Cmi5Verb>(
  Object.entries(CMI5_VERBS).map(([name, id]) => [id, name as Cmi5Verb]),
);

export function cmi5VerbOf(statement: Statement): Cmi5Verb | undefined {
  return VERB_NAMES.get(statement.verb.id);
}

function hasActivity(list: readonly { id: string }[] | undefined, id: string): boolean {
  return list?.some((activity) => activity.id === id) ?? false;
}

export function hasCmi5Category(statement: Statement): boolean {
  return hasActivity(statement.context?.contextActivities?.category, CMI5_CATEGORY);
}

export function hasMoveOnCategory(statement: Statement): boolean {
  return hasActivity(statement.context?.contextActivities?.category, MOVE_ON_CATEGORY);
}

export function sessionIdOf(statement: Statement): unknown {
  return statement.context?.extensions?.[CMI5_EXTENSIONS.sessionId];
}

/**
 * Whether the statement carries the contextTemplate of `session` (10.2.1, 9.6.1, 9.6.2.3, 9.6.3.1):
 * its registration, its session id and the publisher id grouping activity.
 */
export function hasTemplate(
  statement: Statement,
  registration: Cmi5Registration,
  session: Cmi5Session,
): boolean {
  const context = statement.context;
  return (
    context?.registration?.toLowerCase() === registration.registration.toLowerCase() &&
    sessionIdOf(statement) === session.sessionId &&
    hasActivity(context.contextActivities?.grouping, session.publisherId)
  );
}

/** The statement's timestamp in milliseconds; checked to be present before this is called. */
export function timeOf(statement: Statement): number {
  return parseTimestamp(statement.timestamp ?? '')?.epochMs ?? Number.NaN;
}
