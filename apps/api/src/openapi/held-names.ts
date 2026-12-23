import { type Book, type JsonSchema, type Use } from './json-schema.js';

export const ZOD_DEFS = '#/$defs/';
export const SELF = '#';
const UNNAMED = '__schema';

// Under these a schema holds plain values, where `$ref` is only a key someone chose.
const VALUES = ['example', 'examples', 'default', 'const', 'enum'];
// Under these the keys are names, so a field may be called `default` and still hold a schema.
const NAMED = ['properties', 'patternProperties', '$defs'];

export function mapRefs(node: unknown, rename: (ref: string) => string, named = false): unknown {
  if (Array.isArray(node)) {
    return node.map((item) => mapRefs(item, rename));
  }
  if (node === null || typeof node !== 'object') {
    return node;
  }
  const mapped = (key: string, value: unknown): unknown => {
    if (!named && VALUES.includes(key)) {
      return value;
    }
    const isRef = key === '$ref' && typeof value === 'string';
    return isRef ? rename(value) : mapRefs(value, rename, !named && NAMED.includes(key));
  };
  return Object.fromEntries(Object.entries(node).map(([key, value]) => [key, mapped(key, value)]));
}

export function refsOf(node: unknown): string[] {
  const found: string[] = [];
  mapRefs(node, (ref) => {
    found.push(ref);
    return ref;
  });
  return found;
}

// A part and everything it reaches by reference. Two parts are one shape only when all of it is
// the same: a part can read alike while a part it points at differs between input and output.
export function wholeOf(part: JsonSchema, parts: Map<string, JsonSchema>): string {
  const reached = new Map<string, JsonSchema>();
  const follow = (node: JsonSchema): void => {
    for (const ref of refsOf(node)) {
      const target = parts.get(ref);
      if (target && !reached.has(ref)) {
        reached.set(ref, target);
        follow(target);
      }
    }
  };
  follow(part);
  return JSON.stringify([part, [...reached].sort(([a], [b]) => (a < b ? -1 : 1))]);
}

export interface Claim {
  name: string;
  /** False when the same shape is already held under this name. */
  fresh: boolean;
}

function freeName(base: string, io: Use['io'], book: Book): string {
  const taken = (name: string): boolean => Object.hasOwn(book.components, name);
  const sided = `${base}${io === 'input' ? 'Input' : 'Output'}`;
  if (!taken(base) || !taken(sided)) {
    return taken(base) ? sided : base;
  }
  for (let n = 2; ; n += 1) {
    if (!taken(`${base}_${n}`)) {
      return `${base}_${n}`;
    }
  }
}

// The same name for the same shape is one shape used twice. For another shape the name is taken,
// so it gets the direction added (`PersonInput`), then a number.
export function claim(base: string, whole: string, io: Use['io'], book: Book): Claim {
  const held = book.names.get(whole);
  if (held !== undefined) {
    return { name: held, fresh: false };
  }
  const name = freeName(base, io, book);
  book.names.set(whole, name);
  book.components[name] = {};
  return { name, fresh: true };
}

/** Zod's reference to a part, which writes `~` and `/` in its id the JSON Pointer way. */
export const refTo = (id: string): string =>
  `${ZOD_DEFS}${id.replaceAll('~', '~0').replaceAll('/', '~1')}`;

// OpenAPI allows a held name only letters, digits, `.`, `_` and `-`.
const NOT_IN_A_NAME = /~[01]|[^\w.-]/g;

// A part Zod named itself is shared by content alone; a named one, and the shape itself, by name too.
export function baseOf(ref: string, use: Use): { base: string; shared: boolean } {
  if (ref === SELF) {
    return { base: use.name, shared: false };
  }
  const key = ref.slice(ZOD_DEFS.length).replace(NOT_IN_A_NAME, '_');
  return key.startsWith(UNNAMED)
    ? { base: `${use.name}Part${key.slice(UNNAMED.length)}`, shared: true }
    : { base: key, shared: false };
}
