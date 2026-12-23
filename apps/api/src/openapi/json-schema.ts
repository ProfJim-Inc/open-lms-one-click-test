import { z, type ZodType } from 'zod';
import { baseOf, claim, mapRefs, refsOf, refTo, SELF, wholeOf, type Claim } from './held-names.js';
import { dropUnsafeDefault, neverFromText, readsTextItself, type Path } from './shape-checks.js';

export type JsonSchema = Record<string, unknown>;

export interface Problem {
  where: string;
  problem: string;
}

/** What building the document gathers on the way: shapes it holds once, and what it could not say. */
export interface Book {
  components: Record<string, JsonSchema>;
  problems: Problem[];
  /** The name each held shape went under, by what the shape is, to tell a second use from a clash. */
  names: Map<string, string>;
}

export const newBook = (): Book => ({
  // No prototype, so an id such as `__proto__` is a name like any other.
  components: Object.create(null) as Book['components'],
  problems: [],
  names: new Map(),
});

export interface Use {
  /** `input` for what a caller sends, `output` for what the API answers. */
  io: 'input' | 'output';
  name: string;
  /** The values arrive as text (a path or a query), so what a part does with text matters. */
  text?: boolean;
}

export const HELD = '#/components/schemas/';
export const JSON_TYPE = 'application/json';
// JSON has no date. Express writes one as this, and a coerced date reads it.
const DATE: JsonSchema = { type: 'string', format: 'date-time' };
const DATE_AS_TEXT = 'a date in input must be z.coerce.date(): JSON carries a date as text';

function fromZod(shape: ZodType, use: Use, book: Book): JsonSchema {
  const doubts: { path: Path; problem: string }[] = [];
  const excused: Path[] = [];
  const at = (path: Path): string => [use.name, ...path].join('.');
  const schema = z.toJSONSchema(shape, {
    io: use.io,
    unrepresentable: ({ zodSchema, path, message }) => {
      const def = zodSchema._zod.def;
      if (def.type !== 'date') {
        book.problems.push({ where: at(path), problem: message });
        return 'any';
      }
      if (use.io === 'input' && !def.coerce) {
        book.problems.push({ where: at(path), problem: DATE_AS_TEXT });
      }
      return DATE;
    },
    override: ({ zodSchema, jsonSchema, path }) => {
      const def = zodSchema._zod.def;
      dropUnsafeDefault(jsonSchema);
      if (!use.text) {
        return;
      }
      if (readsTextItself(def)) {
        excused.push([...path]);
      }
      const problem = neverFromText(def, path);
      if (problem) {
        doubts.push({ path: [...path], problem });
      }
    },
  });
  // Step by step, not as text: a field may have a dot in its name.
  const isExcused = (path: Path): boolean =>
    excused.some((under) => under.every((step, index) => step === path[index]));
  for (const { path, problem } of doubts.filter((doubt) => !isExcused(doubt.path))) {
    book.problems.push({ where: at(path), problem });
  }
  return schema;
}

// Zod refuses some shapes outright, such as two different shapes under one name.
function described(shape: ZodType, use: Use, book: Book): JsonSchema {
  try {
    return fromZod(shape, use, book);
  } catch (error) {
    const why = error instanceof Error ? error.message : 'unknown';
    book.problems.push({ where: use.name, problem: `the shape cannot be described: ${why}` });
    return {};
  }
}

/** Holds a shape in the document under a name of its own. Call it before the name can be taken. */
export function holdAs(name: string, shape: ZodType, book: Book): void {
  const schema = toJsonSchema(shape, { io: 'output', name }, book);
  const whole = `${name}\n${wholeOf(schema, new Map())}`;
  book.components[claim(name, whole, 'output', book).name] = schema;
}

/**
 * A Zod shape as JSON Schema 2020-12, the dialect OpenAPI 3.1 uses. It never throws: a part with
 * no JSON Schema form is described as any value and reported in `book.problems`. Parts that Zod
 * would put under `$defs`, and a shape that nests itself, are held in `book.components` instead,
 * so every reference points inside the API document.
 */
export function toJsonSchema(shape: ZodType, use: Use, book: Book): JsonSchema {
  const { $schema: _dialect, $defs, ...root } = described(shape, use, book);
  const parts = new Map<string, JsonSchema>(
    Object.entries(($defs ?? {}) as Record<string, JsonSchema>).map(([key, part]) => [
      refTo(key),
      part,
    ]),
  );
  const nested = [root, ...parts.values()].some((part) => refsOf(part).includes(SELF));
  if (nested) {
    parts.set(SELF, root);
  }
  const names = new Map<string, Claim>();
  for (const [ref, part] of parts) {
    const { base, shared } = baseOf(ref, use);
    const whole = wholeOf(part, parts);
    names.set(ref, claim(base, shared ? whole : `${base}\n${whole}`, use.io, book));
  }
  const rename = (ref: string): string => (names.has(ref) ? `${HELD}${names.get(ref)?.name}` : ref);
  for (const [ref, { name, fresh }] of names) {
    if (fresh) {
      book.components[name] = mapRefs(parts.get(ref), rename) as JsonSchema;
    }
  }
  return nested ? { $ref: rename(SELF) } : (mapRefs(root, rename) as JsonSchema);
}
