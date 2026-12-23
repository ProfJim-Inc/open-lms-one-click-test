import { type ZodType } from 'zod';
import { type RouteShapes } from '../http/route-shapes.js';
import { HELD, JSON_TYPE, toJsonSchema, type Book, type JsonSchema } from './json-schema.js';

const TEXT: JsonSchema = { type: 'string' };

export interface Described {
  /** The operation id, which names the route's shapes. */
  id: string;
  /** `get /people/:id`, for reporting. */
  where: string;
  pathParameters: string[];
}

// A shape the document holds by name is read through its name.
function resolve(schema: JsonSchema, book: Book): JsonSchema {
  const ref = typeof schema.$ref === 'string' ? schema.$ref : '';
  return ref.startsWith(HELD) ? (book.components[ref.slice(HELD.length)] ?? schema) : schema;
}

const fieldsOf = (schema: JsonSchema): Record<string, JsonSchema> =>
  (schema.properties ?? {}) as Record<string, JsonSchema>;

const requiredOf = (schema: JsonSchema): string[] => (schema.required ?? []) as string[];

function pathParameters(shapes: RouteShapes, route: Described, book: Book): JsonSchema[] {
  const name = `${route.id}Params`;
  const shape = shapes.params
    ? resolve(toJsonSchema(shapes.params, { io: 'input', name, text: true }, book), book)
    : {};
  if (shapes.params && !shape.properties) {
    const problem = 'params must be one plain object, or its rules for each path value are lost';
    book.problems.push({ where: route.where, problem });
  }
  const fields = fieldsOf(shape);
  for (const field of Object.keys(fields)) {
    if (!route.pathParameters.includes(field)) {
      book.problems.push({ where: route.where, problem: `params names ${field}, not in the path` });
    }
  }
  return route.pathParameters.map((parameter) => ({
    name: parameter,
    in: 'path',
    required: true,
    schema: Object.hasOwn(fields, parameter) ? fields[parameter] : TEXT,
  }));
}

// One parameter per field. A shape that is not a plain list of fields goes as one object that
// OpenAPI spreads over the query string (`style: form`, `explode: true`).
function queryParameters(shapes: RouteShapes, route: Described, book: Book): JsonSchema[] {
  if (!shapes.query) {
    return [];
  }
  const name = `${route.id}Query`;
  const schema = toJsonSchema(shapes.query, { io: 'input', name, text: true }, book);
  const shape = resolve(schema, book);
  if (typeof shape.type === 'string' && shape.type !== 'object') {
    book.problems.push({ where: route.where, problem: 'the query shape must be an object' });
  }
  const plain = shape.type === 'object' && shape.properties && !shape.additionalProperties;
  if (!plain) {
    return [{ name: 'query', in: 'query', required: false, style: 'form', explode: true, schema }];
  }
  const required = requiredOf(shape);
  return Object.entries(fieldsOf(shape)).map(([field, fieldSchema]) => ({
    name: field,
    in: 'query',
    required: required.includes(field),
    schema: fieldSchema,
  }));
}

export function parametersOf(shapes: RouteShapes, route: Described, book: Book): JsonSchema[] {
  return [...pathParameters(shapes, route, book), ...queryParameters(shapes, route, book)];
}

// The helper reads a request with no body as `{}`, so a shape that takes `{}` needs no body.
function takesNoBody(body: ZodType): boolean {
  try {
    return body.safeParse({}).success;
  } catch {
    return false;
  }
}

const NOT_A_BODY = ['string', 'number', 'integer', 'boolean', 'null'];

// A type can be a list (`.nullable()`) and a shape a choice (`z.union`): the reader must take each.
function canBeBody(schema: JsonSchema, book: Book): boolean {
  const shape = resolve(schema, book);
  const choices = (shape.anyOf ?? [shape]) as JsonSchema[];
  const types = choices.flatMap((choice) => resolve(choice, book).type);
  return types.every((type) => !NOT_A_BODY.includes(type as string));
}

export function bodyOf(shapes: RouteShapes, route: Described, book: Book): JsonSchema | undefined {
  if (shapes.rawBody) {
    if (shapes.body) {
      const problem = 'a route reads its body as JSON (`body`) or raw (`rawBody`), not both';
      book.problems.push({ where: route.where, problem });
    }
    // Bytes, not JSON: OpenAPI 3.1 says so by giving the media type no schema.
    return { required: true, content: { [shapes.rawBody]: {} } };
  }
  if (!shapes.body) {
    return undefined;
  }
  const schema = toJsonSchema(shapes.body, { io: 'input', name: `${route.id}Body` }, book);
  // The JSON reader is strict: it refuses a body that is not an object or a list as `bad_json`.
  if (!canBeBody(schema, book)) {
    const problem = 'the body must be an object or a list, the only JSON the helper reads';
    book.problems.push({ where: route.where, problem });
  }
  return { required: !takesNoBody(shapes.body), content: { [JSON_TYPE]: { schema } } };
}
