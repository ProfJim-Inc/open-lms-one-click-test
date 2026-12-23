import { idSource, secondsBetween } from './ids.js';
import { abandonedStatement } from './lms-statements.js';
import { auRecord, isActive, withRecord } from './records.js';
import { type Cmi5Clock, type Cmi5LmsResult, type Cmi5Registration } from './types.js';

/**
 * Ends the active session with an abandoned statement (9.3.6). The duration runs from the launch to
 * the AU's last statement, both on the LMS clock (9.5.4.2). Nothing happens when no session is active.
 */
export function abandonCmi5Session(
  registration: Cmi5Registration,
  clock: Cmi5Clock,
): Cmi5LmsResult {
  const session = registration.session;
  if (!isActive(session)) {
    return { registration, statements: [] };
  }
  const seconds = secondsBetween(session.launchedAt, session.lastReceivedAt ?? session.launchedAt);
  const record = auRecord(registration, session.activityId);
  const statement = abandonedStatement(session.activityId, seconds, {
    id: idSource(clock)(),
    actor: registration.actor,
    registration: registration.registration,
    sessionId: session.sessionId,
    publisherId: session.publisherId,
    now: clock.now,
  });
  const updated = withRecord(registration, {
    ...record,
    totalSeconds: record.totalSeconds + seconds,
  });
  return {
    registration: {
      ...updated,
      session: { ...session, phase: 'abandoned' },
      revision: registration.revision + 1,
    },
    statements: [statement],
  };
}

/** True when the active session has had no AU statement for longer than `idleSeconds`, for a sweeper. */
export function cmi5SessionIdle(
  registration: Cmi5Registration,
  { now, idleSeconds }: { now: number; idleSeconds: number },
): boolean {
  const session = registration.session;
  if (!isActive(session)) {
    return false;
  }
  return now - Date.parse(session.lastReceivedAt ?? session.launchedAt) > idleSeconds * 1000;
}

/**
 * Whether requests of this session may still be accepted (8.2.1, 9.3.6, 9.3.8): until terminated
 * plus the grace period, and never after abandoned or once another launch replaced the session.
 */
export function cmi5SessionOpen(
  registration: Cmi5Registration,
  { sessionId, now, graceSeconds }: { sessionId: string; now: number; graceSeconds: number },
): boolean {
  const session = registration.session;
  if (session?.sessionId !== sessionId) {
    return false;
  }
  if (session.phase === 'terminated') {
    return now <= Date.parse(session.terminatedReceivedAt ?? '') + graceSeconds * 1000;
  }
  return session.phase !== 'abandoned';
}
