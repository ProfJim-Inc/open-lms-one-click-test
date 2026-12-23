import { type Entry } from '../vocabulary.js';
import { ERROR, type Outcome, done, refused } from './errors.js';
import { type ResolvedSettings } from './settings.js';
import { type Scorm2004AttemptState } from './types.js';
import { type Kept, type Mismatch, type Reader } from './values.js';

export interface Context {
  state: Scorm2004AttemptState;
  settings: ResolvedSettings;
  entry: Entry;
  /** Characters that surely still fit in the attempt. Left out until the attempt is measured. */
  room?: number;
}

export type Indexes = readonly number[];

/**
 * One data model element. Names are stored with every index written as 0, so
 * `cmi.objectives.3.id` is looked up as `cmi.objectives.0.id` with indexes [3].
 */
export interface ElementSpec {
  /** Left out for a write-only element. */
  get?: (context: Context, indexes: Indexes) => Outcome<string>;
  /** Left out for a read-only element. A success carries a note for GetDiagnostic, or ''. */
  set?: (context: Context, indexes: Indexes, value: string) => Outcome<string>;
}

export type ElementEntry = readonly [string, ElementSpec];

/** A value that may never have been set: reading it before then is error 403. */
export function initialized(value: string | null): Outcome<string> {
  return value === null ? refused(ERROR.notInitialized, 'has no value yet') : done(value);
}

export function mismatch(code: Mismatch): Outcome<never> {
  return code === ERROR.outOfRange
    ? refused(code, 'was given a number outside its range')
    : refused(code, 'was given a value of the wrong type');
}

/** Stores what the reader accepts, and turns what it refuses into the error. */
export function store(read: Kept | Mismatch, save: (value: string) => void): Outcome<string> {
  if (typeof read === 'number') {
    return mismatch(read);
  }
  save(read.value);
  return done(read.note);
}

export function readOnly(read: (context: Context) => string | null): ElementSpec {
  return { get: (context) => initialized(read(context)) };
}

export interface Found<T> {
  record: T;
  /** Adds a record that is new to its collection. Does nothing for one already there. */
  attach: () => void;
}

/**
 * Finds the record a field lives in. A refusal says why there is none. For a write, the next
 * free place of a collection gives a new record, which joins the collection only when
 * `attach` is called, so a refused value leaves nothing behind.
 */
export type Locate<T> = (
  context: Context,
  indexes: Indexes,
  forWrite: boolean,
) => Outcome<Found<T>>;

/** A record that is always there. */
export function fixed<T>(pick: (state: Scorm2004AttemptState) => T): Locate<T> {
  return (context) => done({ record: pick(context.state), attach: () => undefined });
}

/** Reads a field of a record. */
export function reading<K extends string, T extends Record<K, string | null>>(
  locate: Locate<T>,
  key: K,
): NonNullable<ElementSpec['get']> {
  return (context, indexes) => {
    const found = locate(context, indexes, false);
    return found.ok ? initialized(found.value.record[key]) : found;
  };
}

/** A field of a record, read and written as text. */
export function field<K extends string, T extends Record<K, string | null>>(
  locate: Locate<T>,
  key: K,
  reader: Reader,
): Required<ElementSpec> {
  return {
    get: reading(locate, key),
    set: (context, indexes, value) => {
      const found = locate(context, indexes, true);
      if (!found.ok) {
        return found;
      }
      const target: Record<K, string | null> = found.value.record;
      return store(reader(value), (accepted) => {
        target[key] = accepted;
        found.value.attach();
      });
    },
  };
}

export function writeOnly(spec: Required<ElementSpec>): ElementSpec {
  return { set: spec.set };
}
