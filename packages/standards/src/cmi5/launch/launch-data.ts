import { isUuid } from '../../xapi/formats/identifiers.js';
import { isIri, isWebUrl } from '../../xapi/formats/iri.js';
import {
  CMI5_EXTENSIONS,
  LAUNCH_DATA_STATE_ID,
  LAUNCH_MODES,
  type LaunchMode,
  MOVE_ON_VALUES,
  type MoveOn,
} from '../vocabulary.js';
import { type Cmi5Actor, checkCmi5Actor, copyCmi5Actor } from './actor.js';
import { refuse, requireText } from './input.js';

const MASTERY_SCALE = 10_000;

export interface Cmi5EntitlementKey {
  /** The entitlementKey of the course structure (10.2.7.1). */
  courseStructure: string;
  /** A value agreed with the AU provider (10.2.7.2). */
  alternate?: string;
}

export interface Cmi5LaunchDataInput {
  activityId: string;
  actor: Cmi5Actor;
  registration: string;
  /** New for every launch (9.6.3.1). */
  sessionId: string;
  /** The AU's id in the course structure (9.6.2.3). */
  publisherId: string;
  launchMode: LaunchMode;
  /** The moveOn in effect: the course structure's, or the LMS's own (10.2.5). */
  moveOn: MoveOn;
  masteryScore?: number | null;
  launchParameters?: string | null;
  returnURL?: string | null;
  entitlementKey?: Cmi5EntitlementKey | null;
}

export interface Cmi5ContextTemplate {
  registration: string;
  contextActivities: { grouping: { id: string }[] };
  extensions: Record<string, string>;
}

export interface Cmi5LaunchDataDocument {
  contextTemplate: Cmi5ContextTemplate;
  launchMode: LaunchMode;
  moveOn: MoveOn;
  masteryScore?: number;
  launchParameters?: string;
  returnURL?: string;
  entitlementKey?: Cmi5EntitlementKey;
}

/** The State API PUT that must happen before the launch (10.1): where it goes, and the document. */
export interface Cmi5LaunchData {
  stateId: typeof LAUNCH_DATA_STATE_ID;
  activityId: string;
  agent: Cmi5Actor;
  registration: string;
  document: Cmi5LaunchDataDocument;
}

function checkTarget(input: Cmi5LaunchDataInput): void {
  if (!isIri(input.activityId)) {
    refuse('The activityId must be an IRI (8.1.5).');
  }
  const actorProblem = checkCmi5Actor(input.actor);
  if (actorProblem !== undefined) {
    refuse(`The actor cannot be used: ${actorProblem}`);
  }
  if (!isUuid(input.registration)) {
    refuse('The registration must be a UUID (8.1.4).');
  }
  requireText(input.sessionId, 'session id');
  requireText(input.publisherId, 'publisher id');
  if (!LAUNCH_MODES.includes(input.launchMode)) {
    refuse(`The launchMode must be one of ${LAUNCH_MODES.join(', ')} (10.2.2).`);
  }
  if (!MOVE_ON_VALUES.includes(input.moveOn)) {
    refuse(`The moveOn must be one of ${MOVE_ON_VALUES.join(', ')} (10.2.5).`);
  }
}

/** 10.2.4 allows four decimal places; the LMS MAY write a value other than the course structure's. */
function masteryScore(value: number): number {
  if (!(value >= 0 && value <= 1)) {
    refuse('The masteryScore must be a number from 0 to 1 (10.2.4).');
  }
  return Math.round(value * MASTERY_SCALE) / MASTERY_SCALE;
}

function entitlementKey(value: Cmi5EntitlementKey): Cmi5EntitlementKey {
  if (value.courseStructure === '' || value.alternate === '') {
    refuse('The entitlementKey values must not be empty (10.2.7).');
  }
  return value.alternate === undefined
    ? { courseStructure: value.courseStructure }
    : { courseStructure: value.courseStructure, alternate: value.alternate };
}

function optional(input: Cmi5LaunchDataInput): Partial<Cmi5LaunchDataDocument> {
  const extra: Partial<Cmi5LaunchDataDocument> = {};
  if (input.masteryScore !== undefined && input.masteryScore !== null) {
    extra.masteryScore = masteryScore(input.masteryScore);
  }
  if (input.launchParameters !== undefined && input.launchParameters !== null) {
    extra.launchParameters = input.launchParameters;
  }
  if (input.returnURL !== undefined && input.returnURL !== null) {
    // The AU sends the learner's browser here, so a javascript: url must not get through.
    if (!isWebUrl(input.returnURL)) {
      refuse('The returnURL must be an http or https URL (10.2.6).');
    }
    extra.returnURL = input.returnURL;
  }
  if (input.entitlementKey !== undefined && input.entitlementKey !== null) {
    extra.entitlementKey = entitlementKey(input.entitlementKey);
  }
  return extra;
}

/**
 * The LMS.LaunchData state document (10.2) and the State API target it is written to (10.1). The
 * contextTemplate holds the session id and the publisher id grouping activity (10.2.1), and the
 * registration, which every cmi5 defined statement carries anyway (9.6.1).
 */
export function buildCmi5LaunchData(input: Cmi5LaunchDataInput): Cmi5LaunchData {
  checkTarget(input);
  return {
    stateId: LAUNCH_DATA_STATE_ID,
    activityId: input.activityId,
    agent: copyCmi5Actor(input.actor),
    registration: input.registration,
    document: {
      contextTemplate: {
        registration: input.registration,
        contextActivities: { grouping: [{ id: input.publisherId }] },
        extensions: { [CMI5_EXTENSIONS.sessionId]: input.sessionId },
      },
      launchMode: input.launchMode,
      moveOn: input.moveOn,
      ...optional(input),
    },
  };
}
