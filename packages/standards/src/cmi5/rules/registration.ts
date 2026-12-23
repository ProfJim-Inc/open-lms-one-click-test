import { isUuid } from '../../xapi/formats/identifiers.js';
import { formatTimestamp } from '../../xapi/formats/timestamp.js';
import { type Cmi5Course } from '../course/types.js';
import { cmi5ActivityId } from '../launch/activity-ids.js';
import { type Cmi5Actor, checkCmi5Actor, copyCmi5Actor, sameCmi5Actor } from '../launch/actor.js';
import { refuse } from '../launch/input.js';
import { type Cmi5LaunchData } from '../launch/launch-data.js';
import { CMI5_EXTENSIONS } from '../vocabulary.js';
import { idSource } from './ids.js';
import { launchedStatement } from './lms-statements.js';
import { auRecord, withRecord } from './records.js';
import { dueSatisfiedStatements } from './satisfaction.js';
import { abandonCmi5Session } from './session.js';
import {
  type Cmi5AuRecord,
  type Cmi5Clock,
  type Cmi5LmsResult,
  type Cmi5Registration,
  type Cmi5Session,
} from './types.js';

export interface StartCmi5RegistrationInput {
  /** A new UUID for the learner's enrolment in the course (9.6.1). */
  registration: string;
  actor: Cmi5Actor;
  /** The base of the activity ids of this course import (see cmi5ActivityId). */
  activityIdBase: string;
  course: Cmi5Course;
}

/**
 * The record of a new registration, one AU record per AU, and the satisfied statements already due:
 * moveOn is evaluated at registration time, so blocks of NotApplicable AUs are satisfied now (9.6.1).
 */
export function startCmi5Registration(
  input: StartCmi5RegistrationInput,
  clock: Cmi5Clock,
): Cmi5LmsResult {
  if (!isUuid(input.registration)) {
    refuse('The registration must be a UUID (9.6.1).');
  }
  const actorProblem = checkCmi5Actor(input.actor);
  if (actorProblem !== undefined) {
    refuse(`The actor cannot be used: ${actorProblem}`);
  }
  const aus: Cmi5AuRecord[] = input.course.aus.map((au) => ({
    publisherId: au.id,
    activityId: cmi5ActivityId({ base: input.activityIdBase, publisherId: au.id }),
    moveOn: au.moveOn,
    masteryScore: au.masteryScore,
    completedAt: null,
    passed: null,
    failed: null,
    waived: null,
    progress: null,
    normalSessions: 0,
    totalSeconds: 0,
  }));
  const registration: Cmi5Registration = {
    registration: input.registration,
    actor: copyCmi5Actor(input.actor),
    activityIdBase: input.activityIdBase,
    aus,
    session: null,
    satisfied: [],
    revision: 0,
  };
  const newId = idSource(clock);
  return dueSatisfiedStatements(input.course, registration, {
    sessionId: newId(),
    now: clock.now,
    newId,
  });
}

/** The new session id, once the contextTemplate is one whose statements the rules would accept. */
function newSessionId(
  launchData: Cmi5LaunchData,
  record: Cmi5AuRecord,
  previous: Cmi5Session | null,
): string {
  const template = launchData.document.contextTemplate;
  if (template.contextActivities.grouping[0]?.id !== record.publisherId) {
    refuse(`The contextTemplate must group by the publisher id "${record.publisherId}" (9.6.2.3).`);
  }
  const sessionId = template.extensions[CMI5_EXTENSIONS.sessionId] ?? '';
  if (sessionId === '' || sessionId === previous?.sessionId) {
    refuse('Every launch needs a new session id (9.6.3.1).');
  }
  return sessionId;
}

function newSession(
  launchData: Cmi5LaunchData,
  record: Cmi5AuRecord,
  { sessionId, now }: { sessionId: string; now: number },
): Cmi5Session {
  return {
    sessionId,
    publisherId: record.publisherId,
    activityId: record.activityId,
    launchMode: launchData.document.launchMode,
    launchedAt: formatTimestamp(now),
    phase: 'launched',
    verbs: [],
    initializedAt: null,
    terminatedAt: null,
    latestAt: null,
    terminatedReceivedAt: null,
    lastReceivedAt: null,
  };
}

/**
 * Records a launch: abandons the active session of the registration if there is one (9.3.6), starts
 * the new session from the launch data, and returns the launched statement (9.3.1). `launchUrl` is
 * the AU url without the cmi5 names (9.6.3.4). Call it before the launch data is written and the AU
 * opened.
 */
export function launchCmi5Au(
  registration: Cmi5Registration,
  { launchData, launchUrl }: { launchData: Cmi5LaunchData; launchUrl: string },
  clock: Cmi5Clock,
): Cmi5LmsResult {
  if (
    launchData.registration !== registration.registration ||
    !sameCmi5Actor(launchData.agent, registration.actor)
  ) {
    refuse('The launch data is for another registration or learner.');
  }
  const record = auRecord(registration, launchData.activityId);
  const sessionId = newSessionId(launchData, record, registration.session);
  const abandoned = abandonCmi5Session(registration, clock);
  const { document } = launchData;
  const session = newSession(launchData, record, { sessionId, now: clock.now });
  const current = auRecord(abandoned.registration, record.activityId);
  const updated = withRecord(abandoned.registration, {
    ...current,
    moveOn: document.moveOn,
    masteryScore: document.masteryScore ?? null,
    normalSessions: current.normalSessions + (document.launchMode === 'Normal' ? 1 : 0),
  });
  const launched = launchedStatement(launchData, launchUrl, {
    id: idSource(clock)(),
    actor: registration.actor,
    registration: registration.registration,
    now: clock.now,
  });
  return {
    registration: { ...updated, session, revision: registration.revision + 1 },
    statements: [...abandoned.statements, launched],
  };
}
