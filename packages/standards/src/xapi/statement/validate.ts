import { CONTEXT_ACTIVITY_KEYS } from './context.js';
import {
  Check,
  ProblemList,
  type XapiProblem,
  type XapiVersion,
  communication,
} from './problems.js';
import { type Json, isPlainObject, item, objectAt } from './shape.js';
import { type Statement } from './types.js';
import { walkStatement } from './walk.js';

export interface ValidateStatementOptions {
  /** Which rules apply: xAPI 1.0.3 (the default) or IEEE 9274.1.1 (xAPI 2.0) where it differs. */
  version?: XapiVersion;
}

export type StatementValidation =
  | {
      ok: true;
      /** A copy with every contextActivities list made an array (Data 2.4.6.2). */
      statement: Statement;
      /** True when a signature attachment is present (Data 2.6): the caller must check or refuse it. */
      signed: boolean;
    }
  | { ok: false; problems: XapiProblem[] };

export type StatementsValidation =
  { ok: true; statements: Statement[]; signed: boolean[] } | { ok: false; problems: XapiProblem[] };

/** Spreads keep a `__proto__` key as data, so nothing in the input can change a copy's prototype. */
function normaliseContext(context: unknown): unknown {
  if (!isPlainObject(context) || !isPlainObject(context['contextActivities'])) {
    return context;
  }
  const lists: Json = { ...context['contextActivities'] };
  for (const key of CONTEXT_ACTIVITY_KEYS) {
    if (lists[key] !== undefined && !Array.isArray(lists[key])) {
      lists[key] = [lists[key]];
    }
  }
  return { ...context, contextActivities: lists };
}

function normalise(body: Json): Statement {
  const copy: Json = { ...body };
  if (copy['context'] !== undefined) {
    copy['context'] = normaliseContext(copy['context']);
  }
  const object = copy['object'];
  if (
    isPlainObject(object) &&
    object['objectType'] === 'SubStatement' &&
    object['context'] !== undefined
  ) {
    copy['object'] = { ...object, context: normaliseContext(object['context']) };
  }
  return copy as unknown as Statement;
}

type Walked =
  { ok: true; statement: Statement; signed: boolean } | { ok: false; found: ProblemList };

function walk(input: unknown, options: ValidateStatementOptions): Walked {
  const check = new Check(options.version ?? '1.0.3');
  const body = objectAt(check, '', input);
  const facts = body === undefined ? undefined : walkStatement(check, body);
  return body === undefined || facts === undefined || !check.found.isEmpty
    ? { ok: false, found: check.found }
    : { ok: true, statement: normalise(body), signed: facts.signed };
}

/**
 * Checks one statement against the xAPI statement rules an LRS must enforce, as parsed JSON. Returns a
 * normalised copy or every problem found, each with where it is and the clause it breaks.
 *
 * Duplicate keys cannot be seen once the text is parsed (Data 2.2 leaves that behaviour undefined).
 */
export function validateXapiStatement(
  input: unknown,
  options: ValidateStatementOptions = {},
): StatementValidation {
  const result = walk(input, options);
  return result.ok ? result : { ok: false, problems: result.found.toArray() };
}

/** Moves a statement's problem paths to its place in a batch. */
function placedAt(index: number): (path: string) => string {
  return (path) => item('', index) + (path === '' ? '' : `.${path}`);
}

/** The problem of an id another statement of the batch has (Communication 2.1.2). Notes the id. */
function repeatedId(
  id: string | undefined,
  index: number,
  ids: Map<string, number>,
): XapiProblem | undefined {
  const key = id?.toLowerCase();
  if (key === undefined) {
    return undefined;
  }
  const first = ids.get(key);
  ids.set(key, index);
  return first === undefined
    ? undefined
    : {
        path: `${item('', index)}.id`,
        code: 'duplicate',
        clause: communication('2.1.2'),
        message: `The id is also used by statement ${first} of this batch.`,
      };
}

/**
 * Checks what a POST to the statements resource carries: one statement or a list. The whole batch is
 * refused when any statement in it is (Communication 3.2), and when two of them share an id
 * (Communication 2.1.2; a MUST in IEEE 9274.1.1).
 */
export function validateXapiStatements(
  input: unknown,
  options: ValidateStatementOptions = {},
): StatementsValidation {
  const list = Array.isArray(input) ? input : [input];
  const statements: Statement[] = [];
  const signed: boolean[] = [];
  const problems = new ProblemList();
  const ids = new Map<string, number>();
  list.forEach((entry, index) => {
    const result = walk(entry, options);
    if (!result.ok) {
      problems.addAll(result.found, Array.isArray(input) ? placedAt(index) : (path) => path);
      return;
    }
    const repeated = repeatedId(result.statement.id, index, ids);
    if (repeated !== undefined) {
      problems.add(repeated);
    }
    statements.push(result.statement);
    signed.push(result.signed);
  });
  return problems.isEmpty
    ? { ok: true, statements, signed }
    : { ok: false, problems: problems.toArray() };
}
