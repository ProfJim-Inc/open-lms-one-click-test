import { INTERACTION_TYPES, isOneOf } from '../vocabulary.js';
import {
  type Context,
  type ElementSpec,
  type Found,
  type Indexes,
  type Locate,
  mismatch,
} from './element.js';
import { ERROR, type Outcome, done, refused } from './errors.js';
import { RECORDS } from './limits.js';
import { full, gap, pastTheEnd } from './records.js';
import { correctResponseReader, hasOnePattern, repeatsPattern } from './responses.js';
import { type Scorm2004Interaction } from './types.js';
import { type Kept, longIdentifier } from './values.js';

type Interaction = Locate<Scorm2004Interaction>;
type ListKey = 'objectives' | 'correctResponses';

function readFrom(interaction: Interaction, key: ListKey): ElementSpec['get'] {
  return (context, indexes) => {
    const found = interaction(context, indexes, false);
    if (!found.ok) {
      return found;
    }
    const value = found.value.record[key][indexes[1] ?? -1];
    return value === undefined ? pastTheEnd() : done(value);
  };
}

/** Puts a value at an index of a list that grows one place at a time. */
function put(list: string[], index: number, value: Kept, limit: number): Outcome<string> {
  if (index > list.length) {
    return gap();
  }
  if (index === list.length && list.length >= limit) {
    return full(limit);
  }
  list[index] = value.value;
  return done(value.note);
}

function others(list: readonly string[], index: number): string[] {
  return list.filter((_value, position) => position !== index);
}

type Write = (record: Scorm2004Interaction, index: number, value: string) => Outcome<string>;

function writeTo(interaction: Interaction, write: Write): ElementSpec['set'] {
  return (context: Context, indexes: Indexes, value: string) => {
    const found: Outcome<Found<Scorm2004Interaction>> = interaction(context, indexes, true);
    return found.ok ? write(found.value.record, indexes[1] ?? 0, value) : found;
  };
}

/** RTE 4.2.9: an interaction lists each objective id once (3.1.7.6.6). */
const writeObjectiveId: Write = (record, index, value) => {
  const read = longIdentifier(value);
  if (typeof read === 'number') {
    return mismatch(read);
  }
  if (others(record.objectives, index).includes(read.value)) {
    return refused(ERROR.setFailure, 'must be unique, and the interaction already lists this id');
  }
  return put(record.objectives, index, read, RECORDS.interactionObjectives);
};

/** RTE 4.2.9.1: the pattern follows the rules of the interaction's type, which comes first. */
const writePattern: Write = (record, index, value) => {
  const { type } = record;
  if (type === null || !isOneOf(INTERACTION_TYPES, type)) {
    return refused(ERROR.dependency, 'cannot be set before the type of the interaction');
  }
  if (hasOnePattern(type) && index > 0) {
    return refused(ERROR.setFailure, `cannot be added: a ${type} interaction has one pattern`);
  }
  const read = correctResponseReader(type)(value);
  if (typeof read === 'number') {
    return mismatch(read);
  }
  if (repeatsPattern(type, read.value, others(record.correctResponses, index))) {
    return refused(ERROR.setFailure, 'repeats a pattern the interaction already has');
  }
  return put(record.correctResponses, index, read, RECORDS.correctResponses);
};

export function objectiveIdElement(interaction: Interaction): ElementSpec {
  return {
    get: readFrom(interaction, 'objectives'),
    set: writeTo(interaction, writeObjectiveId),
  };
}

export function patternElement(interaction: Interaction): ElementSpec {
  return {
    get: readFrom(interaction, 'correctResponses'),
    set: writeTo(interaction, writePattern),
  };
}
