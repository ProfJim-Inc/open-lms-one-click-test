import { checkActivity } from './activity.js';
import { checkAgent, checkGroup } from './actor.js';
import { UUID } from './formats.js';
import { type Check, data } from './problems.js';
import {
  type Json,
  allowOnly,
  at,
  formatted,
  objectAt,
  oneOf,
  present,
  required,
} from './shape.js';

export type ObjectKind = 'Activity' | 'Agent' | 'Group' | 'StatementRef' | 'SubStatement';

const OBJECT_TYPES: readonly ObjectKind[] = [
  'Activity',
  'Agent',
  'Group',
  'StatementRef',
  'SubStatement',
];
const OBJECT = data('2.4.4');
const STATEMENT_OBJECT = data('2.4.4.3');

/** A Statement Reference (Data 2.4.4.3): objectType and the UUID of a statement. */
export function checkStatementRef(check: Check, path: string, value: unknown): void {
  const reference = objectAt(check, path, value);
  if (reference === undefined) {
    return;
  }
  allowOnly(check, path, reference, ['objectType', 'id'], STATEMENT_OBJECT);
  if (required(check, path, reference, 'objectType', STATEMENT_OBJECT)) {
    oneOf(
      check,
      at(path, 'objectType'),
      reference['objectType'],
      ['StatementRef'],
      STATEMENT_OBJECT,
    );
  }
  if (required(check, path, reference, 'id', STATEMENT_OBJECT)) {
    formatted(check, at(path, 'id'), reference['id'], UUID);
  }
}

export type SubStatementCheck = (check: Check, path: string, subStatement: Json) => void;

function kindOf(check: Check, path: string, object: Json): ObjectKind | undefined {
  if (!present(object, 'objectType')) {
    // Data 2.4.4: an object without objectType is an Activity.
    return 'Activity';
  }
  const kind = object['objectType'];
  return oneOf(check, at(path, 'objectType'), kind, OBJECT_TYPES, OBJECT)
    ? (kind as ObjectKind)
    : undefined;
}

/**
 * The object of a statement (Data 2.4.4). `subStatement` checks a SubStatement; leave it out inside
 * a SubStatement, where another one is not allowed (Data 2.4.4.3). Returns what the object is.
 */
export function checkObject(
  check: Check,
  path: string,
  value: unknown,
  subStatement: SubStatementCheck | undefined,
): ObjectKind | undefined {
  const object = objectAt(check, path, value);
  const kind = object === undefined ? undefined : kindOf(check, path, object);
  if (object === undefined || kind === undefined) {
    return undefined;
  }
  if (kind === 'Activity') {
    checkActivity(check, path, object);
  } else if (kind === 'Agent') {
    checkAgent(check, path, object);
  } else if (kind === 'Group') {
    checkGroup(check, path, object);
  } else if (kind === 'StatementRef') {
    checkStatementRef(check, path, object);
  } else if (subStatement === undefined) {
    check.report(
      path,
      'not-allowed',
      STATEMENT_OBJECT,
      'A SubStatement must not contain a SubStatement.',
    );
  } else {
    subStatement(check, path, object);
  }
  return kind;
}
