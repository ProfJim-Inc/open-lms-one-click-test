import { type Statement } from './types.js';
import { VOIDED } from './walk.js';

/** True for a statement whose verb is the reserved voided verb (xAPI Data 2.3.2). */
export function isVoidingStatement(statement: Statement): boolean {
  return statement.verb.id === VOIDED;
}

/** The id of the statement a voiding statement voids, or undefined for any other statement. */
export function voidedStatementId(statement: Statement): string | undefined {
  return isVoidingStatement(statement) && statement.object.objectType === 'StatementRef'
    ? statement.object.id
    : undefined;
}

/**
 * Whether a voiding statement takes effect on `target` (Data 2.3.2): a statement is voided if and only
 * if it is not itself a voiding statement. The voiding statement is stored either way, and a missing
 * target is no reason to refuse it.
 */
export function voidingAppliesTo(target: Statement): boolean {
  return !isVoidingStatement(target);
}
