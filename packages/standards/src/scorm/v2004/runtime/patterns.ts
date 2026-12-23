import { isReal } from '../datatypes.js';
import { ERROR } from './errors.js';
import { type Kept, type Mismatch, type Reader, kept } from './values.js';

// The separators of RTE 4.2.9.1: between items, inside a pair, and inside a numeric range.
const ITEM = '[,]';
const PAIR = '[.]';
const RANGE = '[:]';

const FLAG = /^\{(case_matters|order_matters)=([^}]*)\}/;
const BOOLEANS: readonly string[] = ['true', 'false'];

function firstNote(notes: readonly string[]): string {
  return notes.find((note) => note !== '') ?? '';
}

function readItems(item: Reader, value: string): Kept[] | Mismatch {
  const read: Kept[] = [];
  for (const part of value.split(ITEM)) {
    const one = item(part);
    if (typeof one === 'number') {
      return one;
    }
    read.push(one);
  }
  return read;
}

function keptItems(read: readonly Kept[], limit: number): Kept {
  const used = read.slice(0, limit);
  const cutNote =
    read.length > limit
      ? `the value had more than the ${limit} items this LMS keeps, and was cut`
      : '';
  return {
    value: used.map((one) => one.value).join(ITEM),
    note: firstNote([cutNote, ...used.map((one) => one.note)]),
  };
}

/**
 * Items separated by `[,]`. Every item is checked; items past `limit` are then left out, with
 * a note, so that a response is never cut through the middle of an item.
 */
export function list(item: Reader, limit: number): Reader {
  return (value) => {
    const read = readItems(item, value);
    return typeof read === 'number' ? read : keptItems(read, limit);
  };
}

/** A reader that also takes an empty value, for a response in which nothing was picked. */
export function orEmpty(reader: Reader): Reader {
  return (value) => (value === '' ? kept('') : reader(value));
}

/** A list in which no item may appear twice. An empty value is the empty set. */
export function set(item: Reader, limit: number): Reader {
  return (value) => {
    if (value === '') {
      return kept('');
    }
    const read = readItems(item, value);
    if (typeof read === 'number') {
      return read;
    }
    // Every item is compared, as it is kept, before any is left out.
    const values = new Set(read.map((one) => one.value));
    return values.size === read.length ? keptItems(read, limit) : ERROR.typeMismatch;
  };
}

/** `left[.]right`, both parts required. */
export function pair(left: Reader, right: Reader): Reader {
  return (value) => {
    const parts = value.split(PAIR);
    const [first = '', second = ''] = parts;
    const one = parts.length === 2 ? left(first) : ERROR.typeMismatch;
    const two = typeof one === 'number' ? one : right(second);
    if (typeof one === 'number' || typeof two === 'number') {
      return ERROR.typeMismatch;
    }
    return { value: one.value + PAIR + two.value, note: firstNote([one.note, two.note]) };
  };
}

/** `name[.]answer` of a performance step: one separator, and either part may be empty, not both. */
export function step(name: Reader, answer: Reader): Reader {
  return (value) => {
    const parts = value.split(PAIR);
    const [first = '', second = ''] = parts;
    if (parts.length !== 2 || (first === '' && second === '')) {
      return ERROR.typeMismatch;
    }
    const one = first === '' ? kept('') : name(first);
    const two = typeof one === 'number' ? one : answer(second);
    if (typeof one === 'number' || typeof two === 'number') {
      return ERROR.typeMismatch;
    }
    return { value: one.value + PAIR + two.value, note: firstNote([one.note, two.note]) };
  };
}

function isBound(value: string): boolean {
  return value === '' || isReal(value);
}

/** `min[:]max`. Either end may be left out, and the range may not run backwards. */
export function isRange(value: string): boolean {
  const parts = value.split(RANGE);
  const [min = '', max = ''] = parts;
  if (parts.length !== 2 || !isBound(min) || !isBound(max)) {
    return false;
  }
  return min === '' || max === '' || Number(min) <= Number(max);
}

export const range: Reader = (value) => (isRange(value) ? kept(value) : ERROR.typeMismatch);

/** A numeric range when the separator is there, and otherwise whatever `literal` accepts. */
export function rangeOr(literal: Reader): Reader {
  return (value) => (value.includes(RANGE) ? range(value) : literal(value));
}

/** How many characters of flags a value starts with, or undefined when a flag is malformed. */
function flagsLength(value: string, allowed: readonly string[]): number | undefined {
  const seen = new Set<string>();
  let consumed = 0;
  for (;;) {
    const match = FLAG.exec(value.slice(consumed));
    const [whole = '', name = '', setting = ''] = match ?? [];
    if (match === null || !allowed.includes(name)) {
      return consumed;
    }
    if (seen.has(name) || !BOOLEANS.includes(setting)) {
      return undefined;
    }
    seen.add(name);
    consumed += whole.length;
  }
}

/**
 * The `{case_matters=...}` and `{order_matters=...}` a correct response may start with. Each
 * allowed one may appear once, in either order, and must be true or false. What follows is
 * read by `rest`.
 */
export function flags(allowed: readonly string[], rest: Reader): Reader {
  return (value) => {
    const consumed = flagsLength(value, allowed);
    if (consumed === undefined) {
      return ERROR.typeMismatch;
    }
    const read = rest(value.slice(consumed));
    return typeof read === 'number'
      ? read
      : { value: value.slice(0, consumed) + read.value, note: read.note };
  };
}

export function sameSet(first: string, second: string): boolean {
  const sorted = (value: string): string => value.split(ITEM).sort().join(ITEM);
  return sorted(first) === sorted(second);
}
