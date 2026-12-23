import { formatTimestamp } from '../../xapi/formats/timestamp.js';
import { type Cmi5Course } from '../course/types.js';
import { refuse } from '../launch/input.js';
import { idSource } from './ids.js';
import { waivedStatement } from './lms-statements.js';
import { withRecord } from './records.js';
import { dueSatisfiedStatements } from './satisfaction.js';
import { type Cmi5Clock, type Cmi5LmsResult, type Cmi5Registration } from './types.js';

/** The reasons 9.5.5.2 suggests; any other text is allowed. */
export const CMI5_WAIVE_REASONS = [
  'Tested Out',
  'Equivalent AU',
  'Equivalent Outside Activity',
  'Administrative',
] as const;

/**
 * Waives an AU (9.3.7): a waived statement under a new session id, then the satisfied statements it
 * makes due under the same id. An AU can be waived once per registration.
 */
export function waiveCmi5Au(
  registration: Cmi5Registration,
  course: Cmi5Course,
  { publisherId, reason }: { publisherId: string; reason: string },
  clock: Cmi5Clock,
): Cmi5LmsResult {
  const record = registration.aus.find((candidate) => candidate.publisherId === publisherId);
  if (record === undefined) {
    refuse(`The course has no AU "${publisherId}".`);
  }
  if (record.waived !== null) {
    refuse(`The AU "${publisherId}" is already waived in this registration (9.3.7).`);
  }
  if (reason.trim() === '') {
    refuse('A waived statement needs a reason (9.5.5.2).');
  }
  const newId = idSource(clock);
  const sessionId = newId();
  const statement = waivedStatement(record.activityId, reason, {
    id: newId(),
    actor: registration.actor,
    registration: registration.registration,
    sessionId,
    publisherId,
    now: clock.now,
  });
  const waived = withRecord(registration, {
    ...record,
    waived: { at: formatTimestamp(clock.now), reason },
  });
  const due = dueSatisfiedStatements(course, waived, { sessionId, now: clock.now, newId });
  return {
    registration: { ...due.registration, revision: registration.revision + 1 },
    statements: [statement, ...due.statements],
  };
}
