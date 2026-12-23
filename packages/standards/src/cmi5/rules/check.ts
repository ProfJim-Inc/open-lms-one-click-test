import { type Statement } from '../../xapi/statement/types.js';
import { type Cmi5Course } from '../course/types.js';
import { applyStatement } from './apply.js';
import { hasCmi5Category, hasTemplate, sessionIdOf } from './context.js';
import { idSource } from './ids.js';
import { type Problem, problem } from './problem.js';
import { dueSatisfiedStatements } from './satisfaction.js';
import {
  type RuleOptions,
  actorProblems,
  sessionProblems,
  statementProblems,
} from './statement.js';
import { type Cmi5Registration, type Cmi5RuleProblem, type Cmi5StatementKind } from './types.js';

const VOIDED = 'http://adlnet.gov/expapi/verbs/voided';

export interface CheckCmi5StatementsOptions extends RuleOptions {
  /**
   * Accept statements that are neither cmi5 defined nor cmi5 allowed as plain xAPI. Default false:
   * they are refused, as 6.3 recommends. Their actor must still be the launch actor.
   */
  acceptNotAllowed?: boolean;
  newId?: () => string;
}

export type Cmi5StatementsCheck =
  | {
      ok: true;
      registration: Cmi5Registration;
      kinds: Cmi5StatementKind[];
      /** The satisfied statements the LMS must now record (9.3.9). */
      statements: Statement[];
    }
  | { ok: false; status: 400 | 403; problems: Cmi5RuleProblem[] };

/** Defined: the cmi5 category (9.6.2.1). Allowed: the contextTemplate without it. Otherwise not allowed (7.1.3). */
export function classifyCmi5Statement(
  statement: Statement,
  registration: Cmi5Registration,
): Cmi5StatementKind {
  if (hasCmi5Category(statement)) {
    return 'defined';
  }
  const session = registration.session;
  return session !== null && hasTemplate(statement, registration, session)
    ? 'allowed'
    : 'not-allowed';
}

function notAllowedProblems(
  statement: Statement,
  registration: Cmi5Registration,
  options: CheckCmi5StatementsOptions,
): Problem[] {
  // A session id says the AU meant it for a session: one that has ended or never was (9.3.6).
  if (sessionIdOf(statement) !== undefined) {
    return sessionProblems(statement, registration, options);
  }
  return options.acceptNotAllowed === true
    ? actorProblems(statement, registration.actor)
    : [problem('not-cmi5', '7.1.3', 'The statement is neither cmi5 defined nor cmi5 allowed.')];
}

function problemsOf(
  statement: Statement,
  kind: Cmi5StatementKind,
  registration: Cmi5Registration,
  options: CheckCmi5StatementsOptions,
): Problem[] {
  // 6.3: the AU's credentials must not allow voiding, whatever else the statement is.
  if (statement.verb.id === VOIDED) {
    return [problem('voiding-not-allowed', '6.3', 'The AU may not void statements.', 403)];
  }
  if (kind === 'not-allowed') {
    return notAllowedProblems(statement, registration, options);
  }
  return statementProblems(statement, kind, registration, options);
}

/**
 * Checks statements an AU sends, already valid xAPI (validateXapiStatements), against the cmi5 rules,
 * in array order and all or nothing. On success it returns the new registration (revision + 1) and the
 * satisfied statements now due; on failure the problems of the first refused statement.
 *
 * Leave out statements the LRS already holds with the same id and content before calling this: a
 * retried request must succeed (xAPI Communication 2.1.2), but here it would repeat a verb. For a
 * PUT, set the statement's id from the statementId parameter first.
 */
export function checkCmi5Statements(
  registration: Cmi5Registration,
  course: Cmi5Course,
  statements: readonly Statement[],
  options: CheckCmi5StatementsOptions,
): Cmi5StatementsCheck {
  let state = registration;
  const kinds: Cmi5StatementKind[] = [];
  for (const [index, statement] of statements.entries()) {
    const kind = classifyCmi5Statement(statement, state);
    const problems = problemsOf(statement, kind, state, options);
    if (problems.length > 0) {
      const status = problems.some((found) => found.status === 403) ? 403 : 400;
      return { ok: false, status, problems: problems.map((found) => ({ index, ...found })) };
    }
    kinds.push(kind);
    state = applyStatement(state, statement, kind, options.now);
  }
  if (state === registration) {
    return { ok: true, registration, kinds, statements: [] };
  }
  const sessionId = state.session?.sessionId ?? '';
  const due = kinds.includes('defined')
    ? dueSatisfiedStatements(course, state, {
        sessionId,
        now: options.now,
        newId: idSource(options),
      })
    : { registration: state, statements: [] };
  return {
    ok: true,
    registration: { ...due.registration, revision: registration.revision + 1 },
    kinds,
    statements: due.statements,
  };
}
