import { type Statement } from '../../xapi/statement/types.js';
import { type Cmi5Verb } from '../vocabulary.js';
import { timeOf } from './context.js';
import { type Problem, problem } from './problem.js';
import { type Cmi5AuRecord, type Cmi5Session, type Cmi5StatementKind } from './types.js';

const JUDGED: readonly Cmi5Verb[] = ['passed', 'failed'];

function timingProblems(statement: Statement, session: Cmi5Session): Problem[] {
  const at = timeOf(statement);
  if (at < Date.parse(session.initializedAt ?? '')) {
    return [
      problem('before-initialized', '9.3', 'The statement is timestamped before initialized.'),
    ];
  }
  if (session.phase === 'terminated' && at > Date.parse(session.terminatedAt ?? '')) {
    return [problem('after-terminated', '9.3.8', 'The statement is timestamped after terminated.')];
  }
  return [];
}

function lastProblems(statement: Statement, verb: Cmi5Verb, session: Cmi5Session): Problem[] {
  return verb === 'terminated' && timeOf(statement) < Date.parse(session.latestAt ?? '')
    ? [
        problem(
          'terminated-not-last',
          '9.3',
          'terminated is timestamped before another statement of the session.',
        ),
      ]
    : [];
}

function repeatProblems(verb: Cmi5Verb, session: Cmi5Session): Problem[] {
  if (session.verbs.includes(verb)) {
    return [problem('duplicate-verb', '9.3', `The session already has a ${verb} statement.`)];
  }
  if (JUDGED.includes(verb) && session.verbs.some((seen) => JUDGED.includes(seen))) {
    return [problem('passed-and-failed', '9.3', 'A session may have passed or failed, not both.')];
  }
  return [];
}

/**
 * The order rules within a session (9.3, 7.1.1, 7.1.3), by timestamp. A statement timestamped at
 * the same moment as initialized counts as after it, one at the moment of terminated as before it.
 * Nothing is accepted before initialized has been received: the AU MUST send it first.
 */
export function sessionOrderProblems(
  statement: Statement,
  kind: Cmi5StatementKind,
  verb: Cmi5Verb | undefined,
  session: Cmi5Session,
): Problem[] {
  if (session.phase === 'launched') {
    return kind === 'defined' && verb === 'initialized'
      ? []
      : [
          problem(
            'not-initialized',
            '7.1.1',
            'The first statement of a session must be initialized.',
          ),
        ];
  }
  const timing = timingProblems(statement, session);
  if (timing.length > 0 || kind !== 'defined' || verb === undefined) {
    return timing;
  }
  const repeated = repeatProblems(verb, session);
  return repeated.length > 0 ? repeated : lastProblems(statement, verb, session);
}

/** The order rules within a registration, per AU (9.3, 9.3.3, 9.3.4). */
export function registrationOrderProblems(
  statement: Statement,
  verb: Cmi5Verb,
  record: Cmi5AuRecord,
): Problem[] {
  if (verb === 'completed' && record.completedAt !== null) {
    return [
      problem('completed-twice', '9.3.3', 'The AU is already completed in this registration.'),
    ];
  }
  if (verb === 'passed' && record.passed !== null) {
    return [problem('passed-twice', '9.3.4', 'The AU is already passed in this registration.')];
  }
  if (
    verb === 'failed' &&
    record.passed !== null &&
    Date.parse(record.passed.at) <= timeOf(statement)
  ) {
    return [
      problem('failed-after-passed', '9.3', 'A failed statement must not follow a passed one.'),
    ];
  }
  return [];
}
