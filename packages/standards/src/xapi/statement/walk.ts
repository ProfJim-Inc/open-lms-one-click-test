import { checkActor } from './actor.js';
import { checkContext } from './context.js';
import { TIMESTAMP, UUID } from './formats.js';
import { type ObjectKind, checkObject } from './object.js';
import { checkAttachments, checkAuthority, checkVerb } from './parts.js';
import { type Check, data, ieee } from './problems.js';
import { checkResult } from './result.js';
import { type Json, allowOnly, at, formatted, present, required, typed } from './shape.js';

export const VOIDED = 'http://adlnet.gov/expapi/verbs/voided';

const FORMATTING = data('2.2');
const SUB_STATEMENT = data('2.4.4.3');
const VERSION_1_0 = /^1\.0(?:\.\d+)?$/;
const VERSION_2_0 = /^2\.0(?:\.\d+)?$/;
const STATEMENT_KEYS = [
  'id',
  'actor',
  'verb',
  'object',
  'result',
  'context',
  'timestamp',
  'stored',
  'authority',
  'version',
  'attachments',
];
const FORBIDDEN_IN_SUB_STATEMENT = ['id', 'stored', 'version', 'authority'];
const SUB_STATEMENT_KEYS = [
  'objectType',
  'actor',
  'verb',
  'object',
  'result',
  'context',
  'timestamp',
  'attachments',
];

/** What a walk found out that the caller needs. */
export interface WalkFacts {
  objectKind: ObjectKind | undefined;
  signed: boolean;
}

/** actor, verb, object, result, context, timestamp and attachments: shared by a Statement and a SubStatement. */
function checkCore(check: Check, path: string, body: Json, inSubStatement: boolean): WalkFacts {
  for (const key of ['actor', 'verb', 'object']) {
    required(check, path, body, key, FORMATTING);
  }
  if (present(body, 'actor')) {
    checkActor(check, at(path, 'actor'), body['actor']);
  }
  if (present(body, 'verb')) {
    checkVerb(check, at(path, 'verb'), body['verb']);
  }
  const objectKind = present(body, 'object')
    ? checkObject(
        check,
        at(path, 'object'),
        body['object'],
        inSubStatement ? undefined : checkSubStatement,
      )
    : undefined;
  if (present(body, 'result')) {
    checkResult(check, at(path, 'result'), body['result']);
  }
  if (present(body, 'context')) {
    checkContext(check, at(path, 'context'), body['context'], objectKind);
  }
  if (present(body, 'timestamp')) {
    formatted(check, at(path, 'timestamp'), body['timestamp'], TIMESTAMP);
  }
  const signed =
    present(body, 'attachments') &&
    checkAttachments(check, at(path, 'attachments'), body['attachments']);
  return { objectKind, signed };
}

/** A SubStatement (Data 2.4.4.3): a statement without id, stored, version and authority. */
function checkSubStatement(check: Check, path: string, body: Json): void {
  for (const key of FORBIDDEN_IN_SUB_STATEMENT) {
    if (present(body, key)) {
      check.report(
        at(path, key),
        'not-allowed',
        SUB_STATEMENT,
        `A SubStatement must not have "${key}".`,
      );
    }
  }
  const allowed = [...SUB_STATEMENT_KEYS, ...FORBIDDEN_IN_SUB_STATEMENT];
  allowOnly(check, path, body, allowed, SUB_STATEMENT);
  checkCore(check, path, body, true);
}

function checkVersion(check: Check, value: unknown): void {
  if (!typed(check, 'version', value, 'string')) {
    return;
  }
  const accepted =
    VERSION_1_0.test(value as string) ||
    (check.version === '2.0.0' && VERSION_2_0.test(value as string));
  if (!accepted) {
    const clause = check.version === '2.0.0' ? ieee('4.2.4.2') : data('2.4.10');
    check.report('version', 'invalid-value', clause, 'This version of xAPI is not accepted.');
  }
}

function checkVoiding(check: Check, body: Json, objectKind: ObjectKind | undefined): void {
  const verb = body['verb'];
  const voiding = typeof verb === 'object' && verb !== null && (verb as Json)['id'] === VOIDED;
  if (voiding && objectKind !== undefined && objectKind !== 'StatementRef') {
    check.report(
      'object',
      'not-allowed',
      data('2.3.2'),
      'A voiding statement must have a StatementRef as its object.',
    );
  }
}

/** Walks a whole statement and reports every problem to `check`. */
export function walkStatement(check: Check, body: Json): WalkFacts {
  allowOnly(check, '', body, STATEMENT_KEYS, data('2.4'));
  if (present(body, 'id')) {
    formatted(check, 'id', body['id'], UUID);
  }
  const facts = checkCore(check, '', body, false);
  if (present(body, 'stored')) {
    formatted(check, 'stored', body['stored'], TIMESTAMP);
  }
  if (present(body, 'authority')) {
    checkAuthority(check, 'authority', body['authority']);
  }
  if (present(body, 'version')) {
    checkVersion(check, body['version']);
  }
  checkVoiding(check, body, facts.objectKind);
  return facts;
}
