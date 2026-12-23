import { refuse } from '../launch/input.js';
import { type Cmi5AuRecord, type Cmi5Registration, type Cmi5Session } from './types.js';

export function isActive(session: Cmi5Session | null): session is Cmi5Session {
  return session !== null && (session.phase === 'launched' || session.phase === 'initialized');
}

export function auRecord(registration: Cmi5Registration, activityId: string): Cmi5AuRecord {
  const record = registration.aus.find((candidate) => candidate.activityId === activityId);
  if (record === undefined) {
    refuse(`No AU of this registration has the activity id "${activityId}".`);
  }
  return record;
}

export function withRecord(registration: Cmi5Registration, record: Cmi5AuRecord): Cmi5Registration {
  return {
    ...registration,
    aus: registration.aus.map((candidate) =>
      candidate.activityId === record.activityId ? record : candidate,
    ),
  };
}
