import { type JsonSchema } from './json-schema.js';

interface Def {
  type: string;
  coerce?: boolean;
  in?: { _zod: { def: { type: string } } };
}

export type Path = readonly (string | number)[];

const NEVER_FROM_TEXT: Record<string, string> = {
  number: 'z.number() never matches text; use z.coerce.number()',
  boolean: 'z.boolean() never matches text; use z.stringbool()',
};
const FALSE_READ_AS_TRUE = 'z.coerce.boolean() reads the text "false" as true; use z.stringbool()';
const ONE_VALUE_IS_TEXT =
  'one value arrives as text, not as a list; take z.union([z.string(), z.array(z.string())])';
const NEVER_AN_OBJECT = 'a path or query value is text or a list of text, never an object';
const OBJECTS = ['object', 'record', 'map', 'tuple'];

const isField = (path: Path): boolean => path.at(-2) === 'properties';

/** Why a value that arrives as text, in a path or a query, can never be read by this part. */
export function neverFromText(def: Def, path: Path): string | undefined {
  if (def.type === 'boolean' && def.coerce) {
    return FALSE_READ_AS_TRUE;
  }
  if (!def.coerce && NEVER_FROM_TEXT[def.type]) {
    return NEVER_FROM_TEXT[def.type];
  }
  if (!isField(path)) {
    return undefined;
  }
  if (def.type === 'array') {
    return ONE_VALUE_IS_TEXT;
  }
  return OBJECTS.includes(def.type) ? NEVER_AN_OBJECT : undefined;
}

/** `z.preprocess` reads the text itself first, so what follows it may be anything. */
export const readsTextItself = (def: Def): boolean =>
  def.type === 'pipe' && def.in?._zod.def.type === 'transform';

function isSafeToShow(value: unknown, schema: JsonSchema): boolean {
  if (value === null || typeof value === 'number' || typeof value === 'boolean') {
    return true;
  }
  if (typeof value === 'string') {
    return schema.const === value || (Array.isArray(schema.enum) && schema.enum.includes(value));
  }
  return typeof value === 'object' && Object.keys(value).length === 0;
}

/**
 * Zod works a default out when it writes the schema, so free text here could be configuration
 * (an address from the environment) and a made value (an id, the time) would change every build.
 */
export function dropUnsafeDefault(schema: JsonSchema): void {
  if ('default' in schema && !isSafeToShow(schema.default, schema)) {
    delete schema.default;
  }
}
