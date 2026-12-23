import { COMPLETION_STATUSES, SUCCESS_STATUSES } from '../vocabulary.js';
import { type ElementEntry, type ElementSpec, field, mismatch, reading } from './element.js';
import { ERROR, done, refused } from './errors.js';
import { RECORDS, TEXT } from './limits.js';
import { type Collection, existing, placeIn, within } from './records.js';
import { newObjective } from './state.js';
import { type Scorm2004Objective } from './types.js';
import { localized, longIdentifier, oneOf, real } from './values.js';

const ID = 'cmi.objectives.n.id';

const OBJECTIVES: Collection<Scorm2004Objective> = {
  list: (context) => context.state.objectives,
  depth: 0,
  limit: RECORDS.objectives,
};

const objective = existing(OBJECTIVES, ID);
const score = within(objective, (record) => record.score);

/**
 * RTE 4.2.17: the id creates the objective, is unique among objectives (3.1.7.6.6), and
 * cannot be changed once set (3.1.7.6.9). Setting the same id again is allowed.
 */
const OBJECTIVE_ID: ElementSpec = {
  get: reading(objective, 'id'),
  set: (context, indexes, value) => {
    const read = longIdentifier(value);
    if (typeof read === 'number') {
      return mismatch(read);
    }
    const place = placeIn(OBJECTIVES, context, indexes, true);
    if (!('at' in place)) {
      return place;
    }
    if (place.at === 'existing') {
      return place.record.id === read.value
        ? done(read.note)
        : refused(ERROR.setFailure, 'cannot be changed once it is set');
    }
    if (place.list.some((other) => other.id === read.value)) {
      return refused(ERROR.setFailure, 'must be unique, and another objective has this id');
    }
    place.list.push(newObjective(read.value));
    return done(read.note);
  },
};

export const OBJECTIVE_ELEMENTS: readonly ElementEntry[] = [
  ['cmi.objectives.0.id', OBJECTIVE_ID],
  ['cmi.objectives.0.score.scaled', field(score, 'scaled', real(-1, 1))],
  ['cmi.objectives.0.score.raw', field(score, 'raw', real())],
  ['cmi.objectives.0.score.min', field(score, 'min', real())],
  ['cmi.objectives.0.score.max', field(score, 'max', real())],
  ['cmi.objectives.0.success_status', field(objective, 'successStatus', oneOf(SUCCESS_STATUSES))],
  [
    'cmi.objectives.0.completion_status',
    field(objective, 'completionStatus', oneOf(COMPLETION_STATUSES)),
  ],
  ['cmi.objectives.0.progress_measure', field(objective, 'progressMeasure', real(0, 1))],
  ['cmi.objectives.0.description', field(objective, 'description', localized(TEXT.description))],
];
