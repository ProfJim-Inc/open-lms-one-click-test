import { ErrorBody } from '@open-lms/contracts';
import { API_LICENCE, API_NAME, apiVersion } from '../about.js';
import { shapesOf, type RouteShapes } from '../http/route-shapes.js';
import { type RouteInfo } from '../http/route.js';
import { accessFields, describeAccess, SECURITY_SCHEMES } from './access.js';
import { answersOf, ERROR_NAME } from './answers.js';
import { bodyOf, parametersOf, type Described } from './input.js';
import { holdAs, newBook, type Book, type JsonSchema, type Problem } from './json-schema.js';
import { describePath, operationIdOf, tagOf, withoutNames } from './path.js';

// A type alias, not an interface: the route answers with this where an open-ended object is
// expected. The fields are in the order the route's answer shape lists them, so the served and the
// printed document are the same bytes.
export type ApiDocument = {
  openapi: string;
  info: { title: string; version: string; license: { name: string; identifier: string } };
  paths: Record<string, Record<string, JsonSchema>>;
  tags: { name: string }[];
  components: { securitySchemes: JsonSchema; schemas: Record<string, JsonSchema> };
};

export interface BuiltDocument {
  document: ApiDocument;
  /** What the document could not say truthfully. Empty for the real app, which a test checks. */
  problems: Problem[];
}

const METHODS = ['get', 'post', 'put', 'patch', 'delete'];

// By code point, not by locale, so every machine writes the same bytes.
function compare(a: string, b: string): number {
  if (a === b) {
    return 0;
  }
  return a < b ? -1 : 1;
}
const sorted = <T>(record: Record<string, T>): Record<string, T> =>
  Object.fromEntries(Object.entries(record).sort(([a], [b]) => compare(a, b)));

function operationOf(route: RouteInfo, shapes: RouteShapes, described: Described, book: Book) {
  const access = describeAccess(route.access);
  if (access.kind === 'unknown') {
    const problem = 'the access rule is of a kind the document does not know';
    book.problems.push({ where: described.where, problem });
  }
  const parameters = parametersOf(shapes, described, book);
  const requestBody = bodyOf(shapes, described, book);
  return {
    operationId: described.id,
    tags: [tagOf(route.path)],
    ...accessFields(access),
    ...(parameters.length > 0 ? { parameters } : {}),
    ...(requestBody ? { requestBody } : {}),
    responses: answersOf(access, shapes, described, book),
  };
}

function addRoute(route: RouteInfo, paths: ApiDocument['paths'], seen: Set<string>, book: Book) {
  const where = `${route.method} ${route.path}`;
  const report = (problem: string): void => {
    book.problems.push({ where, problem });
  };
  const shapes = shapesOf(route);
  if (!shapes) {
    report('the route has no shapes, so it was not added by api.route');
    return;
  }
  const { template, parameters, describable } = describePath(route.path);
  if (!describable) {
    report('the path has a part OpenAPI cannot describe');
  }
  const id = operationIdOf(route);
  if (seen.has(id)) {
    report(`operation id ${id} is already used`);
  }
  const asOne = withoutNames(template);
  if (Object.keys(paths).some((path) => path !== template && withoutNames(path) === asOne)) {
    report('another route has this path with another parameter name');
  }
  const methods = (paths[template] ??= {});
  if (methods[route.method]) {
    report('the route is declared twice');
    return;
  }
  seen.add(id);
  methods[route.method] = operationOf(
    route,
    shapes,
    { id, where, pathParameters: parameters },
    book,
  );
}

/**
 * The OpenAPI 3.1 document of the routes in the list, built from the shapes each was declared
 * with. It never throws; what it could not say is in `problems`. The same list gives the same
 * document, byte for byte.
 */
export function buildApiDocument(routes: readonly RouteInfo[]): BuiltDocument {
  const book = newBook();
  holdAs(ERROR_NAME, ErrorBody, book);
  const paths: ApiDocument['paths'] = {};
  const seen = new Set<string>();
  // Paths and methods come out in this order, whatever order the routes were added in.
  const inOrder = [...routes].sort(
    (a, b) => compare(a.path, b.path) || METHODS.indexOf(a.method) - METHODS.indexOf(b.method),
  );
  for (const route of inOrder) {
    addRoute(route, paths, seen, book);
  }
  const tags = [...new Set(inOrder.map((route) => tagOf(route.path)))].sort(compare);
  const document: ApiDocument = {
    openapi: '3.1.0',
    info: {
      title: API_NAME,
      version: apiVersion(),
      license: { name: API_LICENCE, identifier: API_LICENCE },
    },
    paths,
    tags: tags.map((name) => ({ name })),
    components: { securitySchemes: SECURITY_SCHEMES, schemas: sorted(book.components) },
  };
  return { document, problems: book.problems };
}
