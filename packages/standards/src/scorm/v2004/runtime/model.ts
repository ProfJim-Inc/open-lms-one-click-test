import { COMMENT_ELEMENTS } from './comments.js';
import { type Context, type ElementSpec } from './element.js';
import { FIXED_ELEMENTS } from './elements.js';
import { ADL_ELEMENTS, targetValidity } from './nav.js';
import { OBJECTIVE_ELEMENTS } from './objectives.js';
import { INTERACTION_ELEMENTS } from './interactions.js';
import { ERROR, type ErrorCode, type Outcome, type Refusal, done, refused } from './errors.js';
import { withinStateLimit } from './state-limit.js';
import { isContainer, isRootKeyword, type Keyword, keywordOf, readKeyword } from './keywords.js';

const ELEMENTS: ReadonlyMap<string, ElementSpec> = new Map([
  ...FIXED_ELEMENTS,
  ...OBJECTIVE_ELEMENTS,
  ...COMMENT_ELEMENTS,
  ...INTERACTION_ELEMENTS,
  ...ADL_ELEMENTS,
]);

// Indexes are written without leading zeros (RTE 4.1.1.2).
const INDEX = /^(?:0|[1-9]\d*)$/;
const NAME_LENGTH_SHOWN = 80;
const READ_ONLY = 'is read only';

interface Path {
  /** The element name with every index written as 0. */
  pattern: string;
  indexes: number[];
}

function parsePath(element: string): Path {
  const segments = element.split('.');
  return {
    pattern: segments.map((segment) => (INDEX.test(segment) ? '0' : segment)).join('.'),
    indexes: segments.filter((segment) => INDEX.test(segment)).map(Number),
  };
}

function shown(element: string): string {
  return element.length > NAME_LENGTH_SHOWN ? `${element.slice(0, NAME_LENGTH_SHOWN)}...` : element;
}

function fail(element: string, code: ErrorCode, detail: string): Refusal {
  return refused(code, `${shown(element)} ${detail}`);
}

function named<T>(element: string, outcome: Outcome<T>): Outcome<T> {
  return outcome.ok ? outcome : fail(element, outcome.code, outcome.detail);
}

function unknown(element: string): Refusal {
  return fail(element, ERROR.undefinedElement, 'is not a SCORM 2004 data model element');
}

/** A keyword can be asked of anything the data model names, and of nothing else. */
function keywordExists(keyword: Keyword): boolean {
  return isRootKeyword(keyword) ?? (ELEMENTS.has(keyword.base) || isContainer(keyword.base));
}

export function readElement(context: Context, element: string): Outcome<string> {
  if (element === '') {
    return refused(ERROR.getFailure, 'GetValue was called without an element name');
  }
  const validity = targetValidity(context, element);
  if (validity !== undefined) {
    return done(validity);
  }
  const { pattern, indexes } = parsePath(element);
  const keyword = keywordOf(pattern);
  if (keyword !== undefined) {
    return keywordExists(keyword)
      ? named(element, readKeyword(keyword, context, indexes))
      : unknown(element);
  }
  const spec = ELEMENTS.get(pattern);
  if (spec === undefined) {
    return unknown(element);
  }
  return spec.get === undefined
    ? fail(element, ERROR.writeOnly, 'is write only')
    : named(element, spec.get(context, indexes));
}

/** A success carries a note for GetDiagnostic, or an empty string. */
export function writeElement(context: Context, element: string, value: string): Outcome<string> {
  if (element === '') {
    return refused(ERROR.setFailure, 'SetValue was called without an element name');
  }
  if (targetValidity(context, element) !== undefined) {
    return fail(element, ERROR.readOnly, READ_ONLY);
  }
  const { pattern, indexes } = parsePath(element);
  const keyword = keywordOf(pattern);
  if (keyword !== undefined) {
    return keywordExists(keyword)
      ? fail(element, ERROR.readOnly, 'is a keyword and cannot be set')
      : unknown(element);
  }
  const spec = ELEMENTS.get(pattern);
  if (spec === undefined) {
    return unknown(element);
  }
  if (spec.set === undefined) {
    return fail(element, ERROR.readOnly, READ_ONLY);
  }
  const { set } = spec;
  const stored = withinStateLimit(context, value, (target) => set(target, indexes, value));
  return stored.ok && stored.value !== ''
    ? { ok: true, value: `${shown(element)}: ${stored.value}` }
    : named(element, stored);
}
