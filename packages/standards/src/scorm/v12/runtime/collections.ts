import { isDecimal, isIdentifier, isString255, isTime, isTimespan } from '../datatypes.js';
import { INTERACTION_RESULTS, INTERACTION_TYPES, LESSON_STATUSES, isOneOf } from '../vocabulary.js';
import { type ElementSpec, type Indexes, type Owner, field, isScore } from './element.js';
import { newInteraction, newObjective } from './state.js';
import {
  type Scorm12AttemptState,
  type Scorm12Interaction,
  type Scorm12Objective,
  type Scorm12Score,
} from './types.js';

/** Arrays grow one record at a time: "shall not skip array numbers" (RTE 3.4.3). */
function recordAt<T>(list: T[], index: number | undefined, make?: () => T): T | undefined {
  if (index === list.length && make !== undefined) {
    list.push(make());
  }
  return index === undefined ? undefined : list[index];
}

const objective: Owner<Scorm12Objective> = (state, [index], create) =>
  recordAt(state.objectives, index, create ? newObjective : undefined);

const objectiveScore: Owner<Scorm12Score> = (state, indexes, create) =>
  objective(state, indexes, create)?.score;

const interaction: Owner<Scorm12Interaction> = (state, [index], create) =>
  recordAt(state.interactions, index, create ? newInteraction : undefined);

type ListKey = 'objectives' | 'correctResponses';

/** A write-only list inside an interaction. Both indexes are checked before anything is added. */
function listItem(key: ListKey, accepts: (value: string) => boolean): ElementSpec {
  return {
    access: 'write',
    accepts,
    get: () => undefined,
    set: (state, [outer, inner], value) => {
      if (outer === undefined || inner === undefined || inner > listLength(state, key, outer)) {
        return false;
      }
      const target = recordAt(state.interactions, outer, newInteraction);
      if (target === undefined) {
        return false;
      }
      target[key][inner] = value;
      return true;
    },
  };
}

function listLength(state: Scorm12AttemptState, key: ListKey, index: number): number {
  return state.interactions[index]?.[key].length ?? 0;
}

function isResult(value: string): boolean {
  return isOneOf(INTERACTION_RESULTS, value) || isDecimal(value);
}

type Entry = readonly [string, ElementSpec];

const OBJECTIVES: readonly Entry[] = [
  ['cmi.objectives.0.id', field(objective, 'id', 'both', isIdentifier)],
  ['cmi.objectives.0.score.raw', field(objectiveScore, 'raw', 'both', isScore)],
  ['cmi.objectives.0.score.min', field(objectiveScore, 'min', 'both', isScore)],
  ['cmi.objectives.0.score.max', field(objectiveScore, 'max', 'both', isScore)],
  [
    'cmi.objectives.0.status',
    field(objective, 'status', 'both', (value) => isOneOf(LESSON_STATUSES, value)),
  ],
];

const INTERACTIONS: readonly Entry[] = [
  ['cmi.interactions.0.id', field(interaction, 'id', 'write', isIdentifier)],
  ['cmi.interactions.0.objectives.0.id', listItem('objectives', isIdentifier)],
  ['cmi.interactions.0.time', field(interaction, 'time', 'write', isTime)],
  [
    'cmi.interactions.0.type',
    field(interaction, 'type', 'write', (value) => isOneOf(INTERACTION_TYPES, value)),
  ],
  ['cmi.interactions.0.correct_responses.0.pattern', listItem('correctResponses', isString255)],
  ['cmi.interactions.0.weighting', field(interaction, 'weighting', 'write', isDecimal)],
  [
    'cmi.interactions.0.student_response',
    field(interaction, 'studentResponse', 'write', isString255),
  ],
  ['cmi.interactions.0.result', field(interaction, 'result', 'write', isResult)],
  ['cmi.interactions.0.latency', field(interaction, 'latency', 'write', isTimespan)],
];

export const COLLECTION_ELEMENTS: readonly Entry[] = [...OBJECTIVES, ...INTERACTIONS];

type Counter = (state: Scorm12AttemptState, indexes: Indexes) => number | undefined;

/** The next free interaction has empty lists, so content can ask for their count before writing. */
function nestedCount(key: ListKey): Counter {
  return (state, [index]) =>
    index !== undefined && index <= state.interactions.length
      ? listLength(state, key, index)
      : undefined;
}

export const COUNTS: ReadonlyMap<string, Counter> = new Map<string, Counter>([
  ['cmi.objectives', (state) => state.objectives.length],
  ['cmi.interactions', (state) => state.interactions.length],
  ['cmi.interactions.0.objectives', nestedCount('objectives')],
  ['cmi.interactions.0.correct_responses', nestedCount('correctResponses')],
]);
