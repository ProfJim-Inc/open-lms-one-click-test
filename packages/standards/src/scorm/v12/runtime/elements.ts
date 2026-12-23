import { isIntegerInRange, isString255, isString4096, isTimespan } from '../datatypes.js';
import { asCmiTimespan } from '../timespan.js';
import { EXIT_VALUES, LESSON_STATUSES, isOneOf } from '../vocabulary.js';
import { type ElementSpec, type Owner, field, isScore, readOnly } from './element.js';
import { type Scorm12AttemptState, type Scorm12Preference, type Scorm12Score } from './types.js';

const attempt: Owner<Scorm12AttemptState> = (state) => state;
const score: Owner<Scorm12Score> = (state) => state.score;
const preference: Owner<Scorm12Preference> = (state) => state.preference;

/** RTE 3.4.4: "the SCO should never set lesson_status to not attempted". */
function isStatusFromContent(value: string): boolean {
  return value !== 'not attempted' && isOneOf(LESSON_STATUSES, value);
}

function integerBetween(min: number, max: number): (value: string) => boolean {
  return (value) => isIntegerInRange(value, min, max);
}

/** RTE 3.4.4 cmi.comments: "The comments should be concatenated together." */
const COMMENTS: ElementSpec = {
  access: 'both',
  accepts: (value, state) => isString4096(state.comments + value),
  get: (context) => context.state.comments,
  set: (state, _indexes, value) => {
    state.comments += value;
    return true;
  },
};

const AUDIO_OFF = -1;
const AUDIO_MAX = 100;
const SPEED_LIMIT = 100;

type Entry = readonly [string, ElementSpec];

const CORE: readonly Entry[] = [
  ['cmi.core.student_id', readOnly((context) => context.settings.learnerId)],
  ['cmi.core.student_name', readOnly((context) => context.settings.learnerName)],
  ['cmi.core.lesson_location', field(attempt, 'lessonLocation', 'both', isString255)],
  ['cmi.core.credit', readOnly((context) => context.settings.credit)],
  ['cmi.core.lesson_status', field(attempt, 'lessonStatus', 'both', isStatusFromContent)],
  ['cmi.core.entry', readOnly((context) => context.entry)],
  ['cmi.core.score.raw', field(score, 'raw', 'both', isScore)],
  ['cmi.core.score.min', field(score, 'min', 'both', isScore)],
  ['cmi.core.score.max', field(score, 'max', 'both', isScore)],
  ['cmi.core.total_time', readOnly((context) => asCmiTimespan(context.state.totalTime))],
  ['cmi.core.lesson_mode', readOnly((context) => context.settings.mode)],
  ['cmi.core.exit', field(attempt, 'exit', 'write', (value) => isOneOf(EXIT_VALUES, value))],
  ['cmi.core.session_time', field(attempt, 'sessionTime', 'write', isTimespan)],
];

const OTHER: readonly Entry[] = [
  ['cmi.suspend_data', field(attempt, 'suspendData', 'both', isString4096)],
  ['cmi.launch_data', readOnly((context) => context.settings.launchData)],
  ['cmi.comments', COMMENTS],
  ['cmi.comments_from_lms', readOnly((context) => context.settings.commentsFromLms)],
  ['cmi.student_data.mastery_score', readOnly((context) => context.settings.masteryScoreText)],
  ['cmi.student_data.max_time_allowed', readOnly((context) => context.settings.maxTimeAllowed)],
  ['cmi.student_data.time_limit_action', readOnly((context) => context.settings.timeLimitAction)],
  [
    'cmi.student_preference.audio',
    field(preference, 'audio', 'both', integerBetween(AUDIO_OFF, AUDIO_MAX)),
  ],
  ['cmi.student_preference.language', field(preference, 'language', 'both', isString255)],
  [
    'cmi.student_preference.speed',
    field(preference, 'speed', 'both', integerBetween(-SPEED_LIMIT, SPEED_LIMIT)),
  ],
  ['cmi.student_preference.text', field(preference, 'text', 'both', integerBetween(-1, 1))],
];

export const FIXED_ELEMENTS: readonly Entry[] = [...CORE, ...OTHER];
