import { isDecimalInRange } from '../datatypes.js';
import { type EntryValue } from '../vocabulary.js';
import { type ResolvedSettings } from './settings.js';
import { type Scorm12AttemptState } from './types.js';

export interface ElementContext {
  state: Scorm12AttemptState;
  settings: ResolvedSettings;
  entry: EntryValue;
}

export type Indexes = readonly number[];

/**
 * One data model element. Names are stored with every array index written as 0, so
 * `cmi.objectives.3.id` is looked up as `cmi.objectives.0.id` with indexes [3].
 */
export interface ElementSpec {
  access: 'read' | 'write' | 'both';
  /** The state is there for the one element whose limit depends on what it already holds. */
  accepts: (value: string, state: Scorm12AttemptState) => boolean;
  /** Undefined when an index points past the end of its array. */
  get: (context: ElementContext, indexes: Indexes) => string | undefined;
  /** False when an index would leave a gap in its array. Nothing is created in that case. */
  set: (state: Scorm12AttemptState, indexes: Indexes, value: string) => boolean;
}

/** Finds the record that holds a field, appending a new record when `create` allows it. */
export type Owner<T> = (
  state: Scorm12AttemptState,
  indexes: Indexes,
  create: boolean,
) => T | undefined;

export function field<K extends string, T extends Record<K, string>>(
  owner: Owner<T>,
  key: K,
  access: 'write' | 'both',
  accepts: (value: string) => boolean,
): ElementSpec {
  return {
    access,
    accepts,
    get: (context, indexes) => owner(context.state, indexes, false)?.[key],
    set: (state, indexes, value) => {
      const target = owner(state, indexes, true);
      if (target === undefined) {
        return false;
      }
      (target as Record<K, string>)[key] = value;
      return true;
    },
  };
}

export function readOnly(read: (context: ElementContext) => string): ElementSpec {
  return { access: 'read', accepts: () => false, get: read, set: () => false };
}

const MAX_SCORE = 100;

/** CMIDecimal or CMIBlank, "a normalized value between 0 and 100" (RTE 3.4.4 score.raw). */
export function isScore(value: string): boolean {
  return value === '' || isDecimalInRange(value, 0, MAX_SCORE);
}
