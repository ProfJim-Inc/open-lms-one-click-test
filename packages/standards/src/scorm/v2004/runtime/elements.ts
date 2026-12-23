import { scorm2004CompletionStatus, scorm2004SuccessStatus } from '../outcome/status.js';
import { AUDIO_CAPTIONING, COMPLETION_STATUSES, EXITS, SUCCESS_STATUSES } from '../vocabulary.js';
import {
  type ElementEntry,
  type ElementSpec,
  field,
  fixed,
  readOnly,
  reading,
  store,
  writeOnly,
} from './element.js';
import { done } from './errors.js';
import { TEXT } from './limits.js';
import { statusRules } from './settings.js';
import { cut, duration, languageOrEmpty, oneOf, real, text } from './values.js';

const attempt = fixed((state) => state);
const score = fixed((state) => state.score);
const preference = fixed((state) => state.preference);

/** The SCO sets a status and the LMS reports one: the two differ when the manifest sets a threshold. */
const COMPLETION_STATUS: ElementSpec = {
  get: (context) => done(scorm2004CompletionStatus(context.state, statusRules(context.settings))),
  set: field(attempt, 'completionStatus', oneOf(COMPLETION_STATUSES)).set,
};

const SUCCESS_STATUS: ElementSpec = {
  get: (context) => done(scorm2004SuccessStatus(context.state, statusRules(context.settings))),
  set: field(attempt, 'successStatus', oneOf(SUCCESS_STATUSES)).set,
};

/** The one limit a launch can raise. */
const SUSPEND_DATA: ElementSpec = {
  get: reading(attempt, 'suspendData'),
  set: (context, _indexes, value) =>
    store(cut(value, context.settings.maxSuspendDataLength), (accepted) => {
      context.state.suspendData = accepted;
    }),
};

const FROM_THE_LMS: readonly ElementEntry[] = [
  ['cmi.completion_threshold', readOnly((c) => c.settings.completionThreshold?.text ?? null)],
  ['cmi.credit', readOnly((context) => context.settings.credit)],
  ['cmi.entry', readOnly((context) => context.entry)],
  ['cmi.launch_data', readOnly((context) => context.settings.launchData)],
  ['cmi.learner_id', readOnly((context) => context.settings.learnerId)],
  ['cmi.learner_name', readOnly((context) => context.settings.learnerName)],
  ['cmi.max_time_allowed', readOnly((context) => context.settings.maxTimeAllowed)],
  ['cmi.mode', readOnly((context) => context.settings.mode)],
  ['cmi.scaled_passing_score', readOnly((c) => c.settings.scaledPassingScore?.text ?? null)],
  ['cmi.time_limit_action', readOnly((context) => context.settings.timeLimitAction)],
  ['cmi.total_time', readOnly((context) => context.state.totalTime)],
];

const FROM_THE_SCO: readonly ElementEntry[] = [
  ['cmi.completion_status', COMPLETION_STATUS],
  ['cmi.exit', writeOnly(field(attempt, 'exit', oneOf(EXITS)))],
  ['cmi.learner_preference.audio_level', field(preference, 'audioLevel', real(0))],
  ['cmi.learner_preference.language', field(preference, 'language', languageOrEmpty)],
  ['cmi.learner_preference.delivery_speed', field(preference, 'deliverySpeed', real(0))],
  [
    'cmi.learner_preference.audio_captioning',
    field(preference, 'audioCaptioning', oneOf(AUDIO_CAPTIONING)),
  ],
  ['cmi.location', field(attempt, 'location', text(TEXT.location))],
  ['cmi.progress_measure', field(attempt, 'progressMeasure', real(0, 1))],
  ['cmi.score.scaled', field(score, 'scaled', real(-1, 1))],
  ['cmi.score.raw', field(score, 'raw', real())],
  ['cmi.score.min', field(score, 'min', real())],
  ['cmi.score.max', field(score, 'max', real())],
  ['cmi.session_time', writeOnly(field(attempt, 'sessionTime', duration))],
  ['cmi.success_status', SUCCESS_STATUS],
  ['cmi.suspend_data', SUSPEND_DATA],
];

export const FIXED_ELEMENTS: readonly ElementEntry[] = [...FROM_THE_LMS, ...FROM_THE_SCO];
