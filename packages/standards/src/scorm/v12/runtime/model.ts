import { COLLECTION_ELEMENTS } from './collections.js';
import { type ElementContext, type ElementSpec } from './element.js';
import { FIXED_ELEMENTS } from './elements.js';
import { ERROR, type Outcome, done, refused } from './errors.js';
import { limitReached } from './limits.js';
import { isContainer, keywordOf, readKeyword } from './keywords.js';

const ELEMENTS: ReadonlyMap<string, ElementSpec> = new Map([
  ...FIXED_ELEMENTS,
  ...COLLECTION_ELEMENTS,
]);

const INDEX = /^(?:0|[1-9]\d*)$/;

interface Path {
  /** The element name with every array index written as 0. */
  pattern: string;
  indexes: number[];
}

function parsePath(element: string): Outcome<Path> {
  if (element === '') {
    return refused(ERROR.invalidArgument, 'The element name is empty');
  }
  const segments = element.split('.');
  if (segments[0] !== 'cmi') {
    return refused(ERROR.notImplemented, `${element} is not part of the cmi data model`);
  }
  const indexes = segments.filter((segment) => INDEX.test(segment)).map(Number);
  const pattern = segments.map((segment) => (INDEX.test(segment) ? '0' : segment)).join('.');
  return done({ pattern, indexes });
}

function unknown(element: string): Outcome<never> {
  return refused(ERROR.invalidArgument, `${element} is not a SCORM 1.2 data model element`);
}

function exists(pattern: string): boolean {
  return ELEMENTS.has(pattern) || isContainer(pattern);
}

export function readElement(context: ElementContext, element: string): Outcome<string> {
  const path = parsePath(element);
  if (!path.ok) {
    return path;
  }
  const { pattern, indexes } = path.value;
  const keyword = keywordOf(pattern);
  if (keyword !== undefined) {
    return exists(keyword.base) ? readKeyword(keyword, context.state, indexes) : unknown(element);
  }
  const spec = ELEMENTS.get(pattern);
  if (spec === undefined) {
    return unknown(element);
  }
  if (spec.access === 'write') {
    return refused(ERROR.writeOnly, `${element} is write only`);
  }
  const value = spec.get(context, indexes);
  return value === undefined ? unknown(element) : done(value);
}

export function writeElement(
  context: ElementContext,
  element: string,
  value: string,
): Outcome<true> {
  const path = parsePath(element);
  if (!path.ok) {
    return path;
  }
  const { pattern, indexes } = path.value;
  const keyword = keywordOf(pattern);
  if (keyword !== undefined) {
    return exists(keyword.base)
      ? refused(ERROR.keyword, `${element} is a keyword and cannot be set`)
      : unknown(element);
  }
  const spec = ELEMENTS.get(pattern);
  if (spec === undefined) {
    return unknown(element);
  }
  if (spec.access === 'read') {
    return refused(ERROR.readOnly, `${element} is read only`);
  }
  if (!spec.accepts(value, context.state)) {
    return refused(ERROR.incorrectType, `${element} does not accept the value it was given`);
  }
  const most = limitReached(context.state, pattern, indexes);
  if (most !== undefined) {
    return refused(ERROR.general, `${element} cannot be added: this LMS keeps at most ${most}`);
  }
  return spec.set(context.state, indexes, value)
    ? done(true)
    : refused(ERROR.invalidArgument, `${element} would skip an array index`);
}
