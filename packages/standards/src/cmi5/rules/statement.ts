import { parseTimestamp } from '../../xapi/formats/timestamp.js';
import { type Statement } from '../../xapi/statement/types.js';
import { type Cmi5Actor, sameCmi5Actor } from '../launch/actor.js';
import { AU_VERBS, type Cmi5Verb } from '../vocabulary.js';
import { cmi5VerbOf, hasMoveOnCategory, hasTemplate, sessionIdOf } from './context.js';
import { registrationOrderProblems, sessionOrderProblems } from './order.js';
import { type Problem, problem } from './problem.js';
import { auRecord } from './records.js';
import { resultProblems } from './result.js';
import {
  type Cmi5AuRecord,
  type Cmi5Registration,
  type Cmi5Session,
  type Cmi5StatementKind,
} from './types.js';

const BROWSING_VERBS: readonly Cmi5Verb[] = ['initialized', 'terminated'];

export interface RuleOptions {
  now: number;
  /** How long after terminated the session's statements are still accepted (9.3.8). */
  graceSeconds: number;
}

/** The AU's token is for one learner, so this holds for every statement sent with it (9.2). */
export function actorProblems(statement: Statement, actor: Cmi5Actor): Problem[] {
  return sameCmi5Actor(statement.actor, actor)
    ? []
    : [problem('other-actor', '9.2', 'The actor must be the launch actor.', 403)];
}

function baseProblems(statement: Statement, actor: Cmi5Actor): Problem[] {
  const problems: Problem[] = [];
  if (statement.id === undefined) {
    problems.push(problem('missing-id', '9.1', 'The AU must give every statement an id.'));
  }
  const timestamp =
    statement.timestamp === undefined ? undefined : parseTimestamp(statement.timestamp);
  if (timestamp === undefined) {
    problems.push(problem('missing-timestamp', '9.7', 'Every statement must have a timestamp.'));
  } else if (!timestamp.isUtc) {
    problems.push(problem('not-utc', '9.7', 'Timestamps must be in UTC.'));
  }
  return [...problems, ...actorProblems(statement, actor)];
}

export function sessionProblems(
  statement: Statement,
  registration: Cmi5Registration,
  options: RuleOptions,
): Problem[] {
  const session = registration.session;
  if (session === null || session.sessionId !== sessionIdOf(statement)) {
    return [problem('no-session', '9.6.3.1', 'The session id is not that of the current session.')];
  }
  if (!hasTemplate(statement, registration, session)) {
    return [
      problem(
        'missing-template',
        '10.2.1',
        'The context must hold the registration and publisher id of the contextTemplate.',
      ),
    ];
  }
  if (session.phase === 'abandoned') {
    return [problem('session-ended', '9.3.6', 'The session was abandoned.')];
  }
  const graceEnd = Date.parse(session.terminatedReceivedAt ?? '') + options.graceSeconds * 1000;
  if (session.phase === 'terminated' && options.now > graceEnd) {
    return [problem('session-ended', '9.3.8', 'The session has terminated.')];
  }
  return [];
}

function verbProblems(
  statement: Statement,
  verb: Cmi5Verb | undefined,
  session: Cmi5Session,
): Problem[] {
  if (verb === undefined) {
    return [
      problem(
        'not-a-cmi5-verb',
        '7.1.3',
        'A statement with the cmi5 category must use a cmi5 verb.',
      ),
    ];
  }
  if (!AU_VERBS.includes(verb)) {
    return [problem('lms-only-verb', '9.3', `Only the LMS may send ${verb} statements.`, 403)];
  }
  const object = statement.object;
  const isActivity = object.objectType === undefined || object.objectType === 'Activity';
  if (!isActivity || object.id !== session.activityId) {
    return [problem('other-object', '9.4', 'The object must be the AU, by its launch activityId.')];
  }
  if (session.launchMode !== 'Normal' && !BROWSING_VERBS.includes(verb)) {
    return [
      problem(
        'mode-forbids-verb',
        '10.2.2',
        `In ${session.launchMode} mode the AU may send only initialized and terminated.`,
      ),
    ];
  }
  return [];
}

function definedProblems(
  statement: Statement,
  session: Cmi5Session,
  record: Cmi5AuRecord,
): Problem[] {
  const verb = cmi5VerbOf(statement);
  const problems = verbProblems(statement, verb, session);
  if (problems.length > 0 || verb === undefined) {
    return problems;
  }
  const result = resultProblems(statement, verb, record.masteryScore);
  return result.length > 0
    ? result
    : [
        ...sessionOrderProblems(statement, 'defined', verb, session),
        ...registrationOrderProblems(statement, verb, record),
      ];
}

/** Every rule a cmi5 defined or allowed statement from the AU must meet, in the current state. */
export function statementProblems(
  statement: Statement,
  kind: Exclude<Cmi5StatementKind, 'not-allowed'>,
  registration: Cmi5Registration,
  options: RuleOptions,
): Problem[] {
  const problems = [
    ...baseProblems(statement, registration.actor),
    ...sessionProblems(statement, registration, options),
  ];
  const session = registration.session;
  if (problems.length > 0 || session === null) {
    return problems;
  }
  if (kind === 'defined') {
    return definedProblems(statement, session, auRecord(registration, session.activityId));
  }
  return hasMoveOnCategory(statement)
    ? [
        problem(
          'move-on-category',
          '9.6.2.2',
          'Only cmi5 defined statements may carry the moveOn category.',
        ),
      ]
    : sessionOrderProblems(statement, kind, undefined, session);
}
