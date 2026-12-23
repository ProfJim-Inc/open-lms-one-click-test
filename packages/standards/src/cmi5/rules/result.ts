import { type Result, type Score, type Statement } from '../../xapi/statement/types.js';
import { CMI5_EXTENSIONS, type Cmi5Verb } from '../vocabulary.js';
import { hasMoveOnCategory } from './context.js';
import { type Problem, problem } from './problem.js';

const SCORED: readonly Cmi5Verb[] = ['passed', 'failed'];
const TIMED: readonly Cmi5Verb[] = ['completed', 'passed', 'failed', 'terminated'];
const INVALID_SCORE = 'invalid-score';

const MASTERY = 'mastery-score';

function rangeProblems(score: Score): Problem[] {
  const problems: Problem[] = [];
  if (score.scaled !== undefined && (score.scaled < 0 || score.scaled > 1)) {
    problems.push(problem(INVALID_SCORE, '9.5.1', 'The scaled score must be from 0 to 1.'));
  }
  if (score.raw !== undefined && (score.min === undefined || score.max === undefined)) {
    problems.push(problem(INVALID_SCORE, '9.5.1', 'A raw score needs min and max.'));
  }
  const numbers = [score.raw, score.min, score.max].filter((value) => value !== undefined);
  if (!numbers.every((value) => Number.isInteger(value))) {
    problems.push(problem(INVALID_SCORE, '9.5.1', 'raw, min and max must be integers.'));
  }
  return problems;
}

function scoreProblems(statement: Statement, verb: Cmi5Verb): Problem[] {
  const score = statement.result?.score;
  if (score === undefined) {
    return [];
  }
  return SCORED.includes(verb)
    ? rangeProblems(score)
    : [
        problem(
          'score-not-allowed',
          '9.5.1',
          'Only passed and failed statements may carry a score.',
        ),
      ];
}

function expected(verb: Cmi5Verb, trueFor: Cmi5Verb, falseFor?: Cmi5Verb): boolean | undefined {
  if (verb === trueFor) {
    return true;
  }
  return verb === falseFor ? false : undefined;
}

function flagProblems(result: Result | undefined, verb: Cmi5Verb): Problem[] {
  const problems: Problem[] = [];
  if (result?.success !== expected(verb, 'passed', 'failed')) {
    problems.push(
      problem(
        'success-mismatch',
        '9.5.2',
        'success must be true on passed, false on failed and absent otherwise.',
      ),
    );
  }
  if (result?.completion !== expected(verb, 'completed')) {
    problems.push(
      problem(
        'completion-mismatch',
        '9.5.3',
        'completion must be true on completed and absent otherwise.',
      ),
    );
  }
  return problems;
}

function durationAndCategoryProblems(statement: Statement, verb: Cmi5Verb): Problem[] {
  const problems: Problem[] = [];
  const result = statement.result;
  if (TIMED.includes(verb) && result?.duration === undefined) {
    problems.push(
      problem('missing-duration', '9.5.4.1', `A ${verb} statement must have a duration.`),
    );
  }
  const flagged = result?.success !== undefined || result?.completion !== undefined;
  if (hasMoveOnCategory(statement) !== flagged) {
    problems.push(
      problem(
        'move-on-category',
        '9.6.2.2',
        'The moveOn category belongs on statements with success or completion, and only there.',
      ),
    );
  }
  return problems;
}

function verdictProblems(verb: Cmi5Verb, scaled: number, masteryScore: number): Problem[] {
  if (verb === 'passed' && scaled < masteryScore) {
    return [problem(MASTERY, '9.3.4', 'A passed score must be at least the masteryScore.')];
  }
  if (verb === 'failed' && scaled >= masteryScore) {
    return [problem(MASTERY, '9.3.5', 'A failed score must be below the masteryScore.')];
  }
  return [];
}

function masteryProblems(
  statement: Statement,
  verb: Cmi5Verb,
  masteryScore: number | null,
): Problem[] {
  const scaled = statement.result?.score?.scaled;
  if (masteryScore === null || !SCORED.includes(verb) || scaled === undefined) {
    return [];
  }
  return statement.context?.extensions?.[CMI5_EXTENSIONS.masteryScore] === masteryScore
    ? verdictProblems(verb, scaled, masteryScore)
    : [
        problem(
          MASTERY,
          '9.6.3.2',
          `The masteryscore extension must be ${masteryScore}, as in the launch data.`,
        ),
      ];
}

/** The result rules of a cmi5 defined statement from the AU (9.5, 9.6.2.2, 9.6.3.2). */
export function resultProblems(
  statement: Statement,
  verb: Cmi5Verb,
  masteryScore: number | null,
): Problem[] {
  return [
    ...scoreProblems(statement, verb),
    ...flagProblems(statement.result, verb),
    ...durationAndCategoryProblems(statement, verb),
    ...masteryProblems(statement, verb, masteryScore),
  ];
}
