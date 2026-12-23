import { type Context, type Found, type Indexes, type Locate } from './element.js';
import { ERROR, type Outcome, type Refusal, done, refused } from './errors.js';

/** A list of records content adds to one at a time. */
export interface Collection<T> {
  list: (context: Context, indexes: Indexes) => T[] | undefined;
  /** Which of the indexes in an element name picks the record. */
  depth: number;
  /** Most records kept. */
  limit: number;
}

const NO_ATTACH = (): undefined => undefined;

export function pastTheEnd(): Refusal {
  return refused(ERROR.getFailure, 'has no record at that index');
}

/** RTE 3.1.7.6.3: records are added in order, so an index past the next free one is refused. */
export function gap(): Refusal {
  return refused(ERROR.setFailure, 'would skip an index: records are added in order');
}

export function full(limit: number): Refusal {
  return refused(ERROR.setFailure, `cannot be added: this LMS keeps at most ${limit} of them`);
}

type Place<T> = { at: 'existing'; record: T } | { at: 'next'; list: T[] } | Refusal;

/** Where an index falls in a collection: on a record, on the next free place, or nowhere. */
export function placeIn<T>(
  collection: Collection<T>,
  context: Context,
  indexes: Indexes,
  forWrite: boolean,
): Place<T> {
  const list = collection.list(context, indexes);
  const index = indexes[collection.depth];
  if (list === undefined || index === undefined) {
    return forWrite ? gap() : pastTheEnd();
  }
  const record = list[index];
  if (record !== undefined) {
    return { at: 'existing', record };
  }
  if (!forWrite) {
    return pastTheEnd();
  }
  if (index > list.length) {
    return gap();
  }
  return list.length >= collection.limit ? full(collection.limit) : { at: 'next', list };
}

/**
 * A record that must already be there. Writing to the next free place is error 408: the
 * element named by `dependency` creates the record and has to be set first.
 */
export function existing<T>(collection: Collection<T>, dependency: string): Locate<T> {
  return (context, indexes, forWrite) => {
    const place = placeIn(collection, context, indexes, forWrite);
    if ('at' in place) {
      return place.at === 'existing'
        ? done({ record: place.record, attach: NO_ATTACH })
        : refused(ERROR.dependency, `cannot be set before ${dependency}`);
    }
    return place;
  };
}

/** A record that any of its fields may create at the next free place. */
export function growing<T>(collection: Collection<T>, make: () => T): Locate<T> {
  return (context, indexes, forWrite) => {
    const place = placeIn(collection, context, indexes, forWrite);
    if (!('at' in place)) {
      return place;
    }
    if (place.at === 'existing') {
      return done({ record: place.record, attach: NO_ATTACH });
    }
    const record = make();
    return done({ record, attach: () => void place.list.push(record) });
  };
}

/** A part of a record, found through the record. */
export function within<T, P>(locate: Locate<T>, pick: (record: T) => P): Locate<P> {
  return (context, indexes, forWrite): Outcome<Found<P>> => {
    const found = locate(context, indexes, forWrite);
    return found.ok
      ? done({ record: pick(found.value.record), attach: found.value.attach })
      : found;
  };
}
