import { STATUS_CODES } from 'node:http';
import { type RouteShapes } from '../http/route-shapes.js';
import { type DescribedAccess } from './access.js';
import { describeFailure, failuresOf, type Failure } from './failures.js';
import { type Described } from './input.js';
import { HELD, JSON_TYPE, toJsonSchema, type Book, type JsonSchema } from './json-schema.js';

export const ERROR_NAME = 'Error';
const ERROR_SHAPE: JsonSchema = { $ref: `${HELD}${ERROR_NAME}` };
const UNSIGNED = 401;
/** Node sends no body with these, whatever the handler answered, so they have no content. */
export const NO_BODY = [204, 205, 304];

const asJson = (schema: JsonSchema): JsonSchema => ({ [JSON_TYPE]: { schema } });
const reasonOf = (status: number): string => STATUS_CODES[status] ?? `Status ${status}`;

const isStatus = (status: number): boolean =>
  Number.isInteger(status) && status >= 200 && status <= 599;

/** What decides the status in code the document cannot read, if anything does. */
function decidedBy({ send, status }: RouteShapes): string | undefined {
  if (send !== undefined) {
    return 'the route has `send`';
  }
  return typeof status === 'function' ? 'status is a function' : undefined;
}

function statusesOf({ send, status = 200, statuses = [] }: RouteShapes): readonly number[] {
  return send !== undefined || typeof status === 'function' ? statuses : [status];
}

function successStatuses(shapes: RouteShapes, route: Described, book: Book): number[] {
  const report = (problem: string): void => {
    book.problems.push({ where: route.where, problem });
  };
  const decider = decidedBy(shapes);
  const known = statusesOf(shapes);
  if (decider && known.length === 0) {
    report(`${decider}, so the route must list \`statuses\``);
  }
  if (!decider && shapes.statuses) {
    report('`statuses` is read only when `status` is a function or the route has `send`');
  }
  for (const wrong of known.filter((one) => !isStatus(one))) {
    report(`${wrong} is not a status`);
  }
  const real = [...new Set(known.filter(isStatus))];
  return real.length > 0 ? real : [200];
}

function failure({ status, codes }: Failure, success: JsonSchema | undefined): JsonSchema {
  const told = describeFailure(codes);
  return {
    description: success ? `${reasonOf(status)}, or a failure. ${told}` : told,
    // What the error handler sets on every 401.
    ...(status === UNSIGNED
      ? { headers: { 'WWW-Authenticate': { schema: { type: 'string', const: 'Bearer' } } } }
      : {}),
    // `anyOf`, not `oneOf`: a loose answer shape takes an error body too.
    content: asJson(success ? { anyOf: [success, ERROR_SHAPE] } : ERROR_SHAPE),
    'x-error-codes': codes,
  };
}

const ANY_OTHER = {
  description:
    'Any other failure, such as `conflict` (409) or `internal` (500). Every failure answers in this one shape.',
  content: asJson(ERROR_SHAPE),
};

const isSuccess = (status: number): boolean => status < 300;

// What `send` writes is not JSON, and the shape is only what the handler hands it. Only a success
// carries it: a refused range, say, has no body.
function sentAnswers(statuses: number[], shapes: RouteShapes, route: Described, book: Book) {
  const types = shapes.sends ?? [];
  if (types.length === 0) {
    const problem = 'the route has `send`, so it must list its media types in `sends`';
    book.problems.push({ where: route.where, problem });
  }
  const content = Object.fromEntries(types.map((type) => [type, {}]));
  const answers: Record<string, JsonSchema> = {};
  for (const status of statuses) {
    const body = isSuccess(status) && !NO_BODY.includes(status) ? { content } : {};
    answers[status] = { description: reasonOf(status), ...body };
  }
  return answers;
}

/** Every answer the route can give: its own, then the failures, then the shape of any other failure. */
export function answersOf(
  access: DescribedAccess,
  shapes: RouteShapes,
  route: Described,
  book: Book,
): Record<string, JsonSchema> {
  const statuses = successStatuses(shapes, route, book);
  if (shapes.send !== undefined) {
    const answers = sentAnswers(statuses, shapes, route, book);
    for (const found of failuresOf(access, shapes, route.pathParameters.length > 0)) {
      answers[found.status] = failure(found, undefined);
    }
    return { ...answers, default: ANY_OTHER };
  }
  const name = `${route.id}Response`;
  // The shape of an answer that is never sent, such as `z.undefined()`, is nobody's concern.
  const sent = statuses.some((status) => !NO_BODY.includes(status));
  const answer = sent ? toJsonSchema(shapes.response, { io: 'output', name }, book) : {};
  const answers: Record<string, JsonSchema> = {};
  for (const status of statuses) {
    const content = NO_BODY.includes(status) ? {} : { content: asJson(answer) };
    answers[status] = { description: reasonOf(status), ...content };
  }
  for (const found of failuresOf(access, shapes, route.pathParameters.length > 0)) {
    answers[found.status] = failure(found, answers[found.status] ? answer : undefined);
  }
  return { ...answers, default: ANY_OTHER };
}
