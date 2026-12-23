import { formatDuration } from '../../xapi/formats/duration.js';
import { formatTimestamp } from '../../xapi/formats/timestamp.js';
import { type Extensions, type Result, type Statement } from '../../xapi/statement/types.js';
import { type Cmi5Actor, copyCmi5Actor } from '../launch/actor.js';
import { type Cmi5LaunchData } from '../launch/launch-data.js';
import {
  CMI5_ACTIVITY_TYPES,
  CMI5_CATEGORY,
  CMI5_EXTENSIONS,
  CMI5_VERBS,
  type Cmi5Verb,
  MOVE_ON_CATEGORY,
} from '../vocabulary.js';

/** Who, where and when for one statement the LMS writes. */
export interface LmsStatementFrame {
  id: string;
  actor: Cmi5Actor;
  registration: string;
  sessionId: string;
  /** The publisher id of the AU, block or course the statement is about (9.6.2.3). */
  publisherId: string;
  now: number;
}

interface Parts {
  objectId: string;
  objectType?: string;
  moveOn?: boolean;
  extensions?: Extensions;
  result?: Result;
}

function lmsStatement(verb: Cmi5Verb, frame: LmsStatementFrame, parts: Parts): Statement {
  const category = [{ id: CMI5_CATEGORY }];
  if (parts.moveOn === true) {
    category.push({ id: MOVE_ON_CATEGORY });
  }
  return {
    id: frame.id,
    actor: copyCmi5Actor(frame.actor),
    verb: { id: CMI5_VERBS[verb], display: { 'en-US': verb } },
    object: {
      objectType: 'Activity',
      id: parts.objectId,
      ...(parts.objectType === undefined ? {} : { definition: { type: parts.objectType } }),
    },
    ...(parts.result === undefined ? {} : { result: parts.result }),
    context: {
      registration: frame.registration,
      contextActivities: { category, grouping: [{ id: frame.publisherId }] },
      extensions: { [CMI5_EXTENSIONS.sessionId]: frame.sessionId, ...parts.extensions },
    },
    timestamp: formatTimestamp(frame.now),
  };
}

/**
 * The launched statement written before the AU is launched (9.3.1), with the launch mode, launch
 * URL, moveOn, masteryScore and launchParameters extensions (9.6.3.2-9.6.3.7).
 */
export function launchedStatement(
  launch: Cmi5LaunchData,
  launchUrl: string,
  frame: Omit<LmsStatementFrame, 'sessionId' | 'publisherId'>,
): Statement {
  const { document } = launch;
  const extensions: Extensions = {
    [CMI5_EXTENSIONS.launchMode]: document.launchMode,
    [CMI5_EXTENSIONS.launchUrl]: launchUrl,
    [CMI5_EXTENSIONS.moveOn]: document.moveOn,
  };
  if (document.masteryScore !== undefined) {
    extensions[CMI5_EXTENSIONS.masteryScore] = document.masteryScore;
  }
  if (document.launchParameters !== undefined) {
    extensions[CMI5_EXTENSIONS.launchParameters] = document.launchParameters;
  }
  const template = document.contextTemplate;
  return lmsStatement(
    'launched',
    {
      ...frame,
      sessionId: template.extensions[CMI5_EXTENSIONS.sessionId] ?? '',
      publisherId: template.contextActivities.grouping[0]?.id ?? '',
    },
    { objectId: launch.activityId, extensions },
  );
}

/** The abandoned statement for a session that ended without terminated (9.3.6, 9.5.4.2). */
export function abandonedStatement(
  activityId: string,
  durationSeconds: number,
  frame: LmsStatementFrame,
): Statement {
  return lmsStatement('abandoned', frame, {
    objectId: activityId,
    result: { duration: formatDuration(durationSeconds) },
  });
}

/** The waived statement: success and completion true, the reason, the moveOn category (9.3.7). */
export function waivedStatement(
  activityId: string,
  reason: string,
  frame: LmsStatementFrame,
): Statement {
  return lmsStatement('waived', frame, {
    objectId: activityId,
    moveOn: true,
    result: { success: true, completion: true, extensions: { [CMI5_EXTENSIONS.reason]: reason } },
  });
}

/** The satisfied statement about a block or the course, by its LMS object id (9.3.9, 9.4). */
export function satisfiedStatement(
  objectId: string,
  kind: 'block' | 'course',
  frame: LmsStatementFrame,
): Statement {
  return lmsStatement('satisfied', frame, { objectId, objectType: CMI5_ACTIVITY_TYPES[kind] });
}
