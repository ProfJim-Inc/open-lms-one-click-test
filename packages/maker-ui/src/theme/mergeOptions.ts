import { isValidElement } from 'react';

type PlainObject = Record<string, unknown>;

// React elements are plain object literals in React 19; they must replace, never merge.
const isPlainObject = (value: unknown): value is PlainObject =>
  typeof value === 'object' &&
  value !== null &&
  !Array.isArray(value) &&
  !isValidElement(value) &&
  Object.getPrototypeOf(value) === Object.prototype;

function mergeTwo(base: PlainObject, override: PlainObject): PlainObject {
  const out: PlainObject = { ...base };
  for (const [key, value] of Object.entries(override)) {
    if (value === undefined) {
      continue;
    }
    const current = out[key];
    out[key] = isPlainObject(current) && isPlainObject(value) ? mergeTwo(current, value) : value;
  }
  return out;
}

/**
 * Deep-merges plain option objects left to right. Arrays, functions, React elements and
 * primitives replace; keys set to `undefined` count as unset and keep the earlier value.
 */
export function mergeOptions<T extends object>(base: T, ...overrides: readonly object[]): T {
  let merged = base as unknown as PlainObject;
  for (const override of overrides) {
    merged = mergeTwo(merged, override as PlainObject);
  }
  return merged as unknown as T;
}
