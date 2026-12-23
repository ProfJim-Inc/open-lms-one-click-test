import { INTERACTION_RESULTS, INTERACTION_TYPES, isOneOf } from '../vocabulary.js';
import { type ElementEntry, type ElementSpec, field, mismatch, reading, store } from './element.js';
import { ERROR, done, refused } from './errors.js';
import { objectiveIdElement, patternElement } from './interaction-lists.js';
import { RECORDS, TEXT } from './limits.js';
import { type Collection, existing, placeIn } from './records.js';
import { learnerResponseReader } from './responses.js';
import { newInteraction } from './state.js';
import { type Scorm2004Interaction } from './types.js';
import {
  type Reader,
  duration,
  kept,
  localized,
  longIdentifier,
  oneOf,
  real,
  timestamp,
} from './values.js';

const INTERACTIONS: Collection<Scorm2004Interaction> = {
  list: (context) => context.state.interactions,
  depth: 0,
  limit: RECORDS.interactions,
};

const interaction = existing(INTERACTIONS, 'cmi.interactions.n.id');

/**
 * RTE 4.2.9: the id creates the interaction. The standard advises against changing it and
 * does not forbid it, and it does not ask for ids to be unique among interactions.
 */
const INTERACTION_ID: ElementSpec = {
  get: reading(interaction, 'id'),
  set: (context, indexes, value) => {
    const read = longIdentifier(value);
    if (typeof read === 'number') {
      return mismatch(read);
    }
    const place = placeIn(INTERACTIONS, context, indexes, true);
    if (!('at' in place)) {
      return place;
    }
    if (place.at === 'existing') {
      place.record.id = read.value;
    } else {
      place.list.push(newInteraction(read.value));
    }
    return done(read.note);
  },
};

const number = real();

/** RTE 4.2.9: one of four words, or a number. */
const result: Reader = (value) =>
  isOneOf(INTERACTION_RESULTS, value) ? kept(value) : number(value);

/** RTE 4.2.9.2: the response follows the rules of the interaction's type, which comes first. */
const LEARNER_RESPONSE: ElementSpec = {
  get: reading(interaction, 'learnerResponse'),
  set: (context, indexes, value) => {
    const found = interaction(context, indexes, true);
    if (!found.ok) {
      return found;
    }
    const { record } = found.value;
    if (record.type === null || !isOneOf(INTERACTION_TYPES, record.type)) {
      return refused(ERROR.dependency, 'cannot be set before the type of the interaction');
    }
    return store(learnerResponseReader(record.type)(value), (accepted) => {
      record.learnerResponse = accepted;
    });
  },
};

const PREFIX = 'cmi.interactions.0.';

const FIELDS: readonly ElementEntry[] = [
  ['id', INTERACTION_ID],
  ['type', field(interaction, 'type', oneOf(INTERACTION_TYPES))],
  ['objectives.0.id', objectiveIdElement(interaction)],
  ['timestamp', field(interaction, 'timestamp', timestamp)],
  ['correct_responses.0.pattern', patternElement(interaction)],
  ['weighting', field(interaction, 'weighting', number)],
  ['learner_response', LEARNER_RESPONSE],
  ['result', field(interaction, 'result', result)],
  ['latency', field(interaction, 'latency', duration)],
  ['description', field(interaction, 'description', localized(TEXT.description))],
];

export const INTERACTION_ELEMENTS: readonly ElementEntry[] = FIELDS.map(
  ([name, spec]) => [PREFIX + name, spec] as const,
);
