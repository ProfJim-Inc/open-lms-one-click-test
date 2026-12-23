import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { ERROR_CODES } from '@open-lms/contracts';
import { testApp } from '../../__tests__/test-app.js';
import { type Api } from '../../http/route.js';
import { describeAccess } from '../access.js';
import { buildApiDocument } from '../document.js';

const Ok = z.object({ ok: z.boolean() });
const ok = () => ({ ok: true });
const ID = z.object({ id: z.guid() });
const ERROR = { $ref: '#/components/schemas/Error' };
const JSON_TYPE = 'application/json';

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

function describeRoutes(register: (api: Api) => void) {
  const { api } = testApp(register);
  const { document, problems } = buildApiDocument(api.routes);
  return { document: document as Json, problems, paths: document.paths as Json };
}

const open = (api: Api) =>
  api.route({ method: 'get', path: '/open', access: 'public', response: Ok, handler: ok });
const mine = (api: Api) =>
  api.route({ method: 'get', path: '/mine', access: 'signed-in', response: Ok, handler: ok });
const people = (api: Api) =>
  api.route({ method: 'get', path: '/people', access: 'people.read', response: Ok, handler: ok });
const person = (api: Api) =>
  api.route({
    method: 'get',
    path: '/people/:id',
    access: 'people.read',
    params: ID,
    response: Ok,
    handler: ok,
  });
const addMember = (api: Api) =>
  api.route({
    method: 'post',
    path: '/org-units/:id/members',
    access: 'people.manage',
    params: ID,
    query: z.object({ limit: z.coerce.number().int().default(20), note: z.string() }),
    body: z.object({ userId: z.guid() }),
    response: Ok,
    status: 201,
    handler: ok,
  });
const upload = (api: Api) =>
  api.route({
    method: 'put',
    path: '/upload',
    access: 'people.manage',
    rawBody: 'application/zip',
    response: Ok,
    handler: ok,
  });

describe('the document', () => {
  it('is OpenAPI 3.1 and names the API, its version and its licence', () => {
    const { document } = describeRoutes(open);

    expect(document.openapi).toBe('3.1.0');
    expect(document.info).toEqual({
      title: 'open-lms API',
      version: 'dev',
      license: { name: 'AGPL-3.0-only', identifier: 'AGPL-3.0-only' },
    });
  });

  it('says nothing about where the install is', () => {
    expect(describeRoutes(open).document).not.toHaveProperty('servers');
  });

  it('holds the one error shape, with every code', () => {
    const { document } = describeRoutes(open);
    const shape = document.components.schemas.Error;

    expect(shape.properties.error.properties.code.enum).toEqual([...ERROR_CODES]);
    expect(shape.properties.error.required).toEqual(['code', 'message', 'requestId']);
  });

  it('lists paths in order whatever order the routes were added in', () => {
    const { paths } = describeRoutes((api) => {
      people(api);
      open(api);
      mine(api);
    });

    expect(Object.keys(paths)).toEqual(['/mine', '/open', '/people']);
  });

  it('puts two methods of one path under that path, read before write', () => {
    const { paths } = describeRoutes((api) => {
      api.route({
        method: 'post',
        path: '/people',
        access: 'people.manage',
        body: z.object({ email: z.string() }),
        response: Ok,
        handler: ok,
      });
      people(api);
    });

    expect(Object.keys(paths['/people'])).toEqual(['get', 'post']);
  });

  it('lists each tag once, in order', () => {
    const { document } = describeRoutes((api) => {
      person(api);
      people(api);
      open(api);
    });

    expect(document.tags).toEqual([{ name: 'open' }, { name: 'people' }]);
  });

  it('lists tags in order even where the paths sort the other way', () => {
    const { document, paths } = describeRoutes((api) => {
      api.route({ method: 'get', path: '/org/chart', access: 'public', response: Ok, handler: ok });
      api.route({ method: 'get', path: '/org-units', access: 'public', response: Ok, handler: ok });
    });

    expect(Object.keys(paths)).toEqual(['/org-units', '/org/chart']);
    expect(document.tags).toEqual([{ name: 'org' }, { name: 'org-units' }]);
  });
});

describe('an operation', () => {
  it('writes path parameters the OpenAPI way', () => {
    const { paths } = describeRoutes(addMember);

    expect(Object.keys(paths)).toEqual(['/org-units/{id}/members']);
  });

  it.each([
    ['get', '/people', people, 'getPeople'],
    ['get', '/people/{id}', person, 'getPeopleById'],
    ['post', '/org-units/{id}/members', addMember, 'postOrgUnitsByIdMembers'],
  ] as const)('%s %s is called %s%s', (method, path, register, id) => {
    expect(describeRoutes(register).paths[path][method].operationId).toBe(id);
  });

  it('is tagged with the first part of its path', () => {
    const { paths } = describeRoutes(addMember);

    expect(paths['/org-units/{id}/members'].post.tags).toEqual(['org-units']);
  });
});

describe('who may call', () => {
  it('a public route: nobody has to sign in', () => {
    const { get } = describeRoutes(open).paths['/open'];

    expect(get.security).toEqual([]);
    expect(get['x-access']).toBe('public');
    expect(get).not.toHaveProperty('x-permission');
    expect(get.description).toBe('Needs no sign-in.');
  });

  it('a signed-in route: a bearer token and no permission', () => {
    const { get } = describeRoutes(mine).paths['/mine'];

    expect(get.security).toEqual([{ bearer: [] }]);
    expect(get['x-access']).toBe('signed-in');
    expect(get).not.toHaveProperty('x-permission');
    expect(get.description).toBe('Needs sign-in.');
  });

  it('a route behind a permission: a bearer token and that permission', () => {
    const { get } = describeRoutes(people).paths['/people'];

    expect(get.security).toEqual([{ bearer: [] }]);
    expect(get['x-access']).toBe('permission');
    expect(get['x-permission']).toBe('people.read');
    expect(get.description).toBe('Needs sign-in and the `people.read` permission.');
  });

  // Another change adds a rule that is an object; the list then holds it as it was declared.
  const withRule = (access: unknown) => {
    const { api } = testApp(people);
    Object.assign(api.routes[0], { access });
    const built = buildApiDocument(api.routes);
    return { get: (built.document.paths as Json)['/people'].get, problems: built.problems };
  };

  it('a rule that names its permission and where it can be held', () => {
    const { get, problems } = withRule({ permission: 'people.read', over: 'unit' });

    expect(get.security).toEqual([{ bearer: [] }]);
    expect(get['x-access']).toBe('permission');
    expect(get['x-permission']).toBe('people.read');
    expect(get['x-permission-over']).toBe('unit');
    expect(get.description).toBe(
      'Needs sign-in and the `people.read` permission, held over the organisation or over one unit.',
    );
    expect(get.responses['403']['x-error-codes']).toContain('forbidden');
    expect(problems).toEqual([]);
  });

  it('a rule that any of several permissions meets: each one, and where it can be held', () => {
    const rules = [{ permission: 'people.read', over: 'unit' }, 'courses.manage'];
    const { get, problems } = withRule({ anyOf: rules });

    expect(get.security).toEqual([{ bearer: [] }]);
    expect(get['x-access']).toBe('any-permission');
    expect(get['x-any-permission']).toEqual([
      { permission: 'people.read', over: 'unit' },
      { permission: 'courses.manage' },
    ]);
    expect(get).not.toHaveProperty('x-permission');
    expect(get.description).toBe(
      'Needs sign-in and at least one of these permissions: `people.read`, held over the organisation or over one unit; `courses.manage`.',
    );
    expect(get.responses['403']['x-error-codes']).toContain('forbidden');
    expect(problems).toEqual([]);
  });

  it.each([
    ['no rule at all', []],
    ['one rule nobody can read', ['people.read', { someNewRule: true }]],
  ])('a choice with %s: reported, and none of it told', (_what, anyOf) => {
    const { get, problems } = withRule({ anyOf });

    expect(get['x-access']).toBe('unknown');
    expect(get).not.toHaveProperty('x-any-permission');
    expect(problems).toHaveLength(1);
  });

  it('a rule of a kind nobody described: sign-in is still asked for, and it is reported', () => {
    const { get, problems } = withRule({ someNewRule: true });

    expect(get.security).toEqual([{ bearer: [] }]);
    expect(get['x-access']).toBe('unknown');
    expect(get.responses['401']).toBeDefined();
    expect(problems).toEqual([
      { where: 'get /people', problem: 'the access rule is of a kind the document does not know' },
    ]);
  });

  it('is by bearer token from the sign-in server', () => {
    const { document } = describeRoutes(mine);

    expect(document.components.securitySchemes.bearer).toMatchObject({
      type: 'http',
      scheme: 'bearer',
    });
  });
});

describe('the input', () => {
  const operation = () => describeRoutes(addMember).paths['/org-units/{id}/members'].post;
  const parameter = (name: string) =>
    operation().parameters.find((p: Json) => p.name === name) as Json;

  it('has each path parameter, required, with its shape', () => {
    expect(parameter('id')).toMatchObject({
      in: 'path',
      required: true,
      schema: { type: 'string', format: 'uuid' },
    });
  });

  it('has each query value with the type it is read as', () => {
    expect(parameter('limit')).toEqual({
      name: 'limit',
      in: 'query',
      required: false,
      schema: expect.objectContaining({ type: 'integer', default: 20 }),
    });
  });

  it('marks a query value with no default as required', () => {
    expect(parameter('note').required).toBe(true);
  });

  it('has the body as JSON', () => {
    expect(operation().requestBody).toEqual({
      required: true,
      content: {
        [JSON_TYPE]: {
          schema: {
            type: 'object',
            properties: { userId: expect.objectContaining({ format: 'uuid' }) },
            required: ['userId'],
          },
        },
      },
    });
  });

  it('has a body the handler reads itself under its own media type, with no JSON shape', () => {
    const { paths, problems } = describeRoutes(upload);

    expect(paths['/upload'].put.requestBody).toEqual({
      required: true,
      content: { 'application/zip': {} },
    });
    expect(problems).toEqual([]);
  });

  it('does not ask for a body the route can do without', () => {
    const { paths } = describeRoutes((api) =>
      api.route({
        method: 'post',
        path: '/exports',
        access: 'people.read',
        body: z.object({ format: z.enum(['csv', 'json']).default('csv') }),
        response: Ok,
        handler: ok,
      }),
    );

    expect(paths['/exports'].post.requestBody.required).toBe(false);
  });

  it('has neither parameters nor a body when the route reads none', () => {
    const { get } = describeRoutes(open).paths['/open'];

    expect(get).not.toHaveProperty('parameters');
    expect(get).not.toHaveProperty('requestBody');
  });

  it('describes a path parameter the route gave no shape for as text', () => {
    const { paths, problems } = describeRoutes((api) =>
      api.route({
        method: 'get',
        path: '/files/:name',
        access: 'signed-in',
        response: Ok,
        handler: ok,
      }),
    );

    expect(paths['/files/{name}'].get.parameters).toEqual([
      { name: 'name', in: 'path', required: true, schema: { type: 'string' } },
    ]);
    expect(problems).toEqual([]);
  });

  it('sends a query that is not a plain list of fields as one spread-out object', () => {
    const { paths } = describeRoutes((api) =>
      api.route({
        method: 'get',
        path: '/search',
        access: 'signed-in',
        query: z.union([z.object({ name: z.string() }), z.object({ email: z.string() })]),
        response: Ok,
        handler: ok,
      }),
    );

    expect(paths['/search'].get.parameters).toEqual([
      {
        name: 'query',
        in: 'query',
        required: false,
        style: 'form',
        explode: true,
        schema: expect.objectContaining({ anyOf: expect.any(Array) }),
      },
    ]);
  });
});

describe('the answers', () => {
  const answersOf = (register: (api: Api) => void, path: string, method = 'get') =>
    describeRoutes(register).paths[path][method].responses as Json;

  it('are 200 with the answer shape unless the route says otherwise', () => {
    expect(answersOf(open, '/open')['200']).toEqual({
      description: 'OK',
      content: {
        [JSON_TYPE]: {
          schema: {
            type: 'object',
            properties: { ok: { type: 'boolean' } },
            required: ['ok'],
            additionalProperties: false,
          },
        },
      },
    });
  });

  it('use the status the route declares', () => {
    const answers = answersOf(addMember, '/org-units/{id}/members', 'post');

    expect(answers['201'].description).toBe('Created');
    expect(answers).not.toHaveProperty('200');
  });

  it('list every status a status function can answer', () => {
    const answers = answersOf(
      (api) =>
        api.route({
          method: 'get',
          path: '/ready',
          access: 'public',
          response: Ok,
          status: (result) => (result.ok ? 200 : 503),
          statuses: [200, 503],
          handler: ok,
        }),
      '/ready',
    );

    expect(Object.keys(answers)).toEqual(['200', '503', 'default']);
    expect(answers['503'].content[JSON_TYPE].schema).toEqual(
      answers['200'].content[JSON_TYPE].schema,
    );
  });

  it('have no body where the status sends none', () => {
    const { paths } = describeRoutes((api) =>
      api.route({
        method: 'delete',
        path: '/things',
        access: 'public',
        response: Ok,
        status: 204,
        handler: ok,
      }),
    );

    expect(paths['/things'].delete.responses['204']).toEqual({ description: 'No Content' });
  });

  it('need no describable shape where the status sends no body', () => {
    const gone = (status: number) =>
      describeRoutes((api) =>
        api.route({
          method: 'delete',
          path: '/things',
          access: 'public',
          response: z.undefined(),
          status,
          handler: () => undefined,
        }),
      );

    expect(gone(204).problems).toEqual([]);
    expect(gone(204).document.components.schemas).not.toHaveProperty('deleteThingsResponse');
    expect(gone(200).problems).toHaveLength(1);
  });

  it('report statuses beside a fixed status, where nothing reads them', () => {
    const { problems, paths } = describeRoutes((api) =>
      api.route({
        method: 'post',
        path: '/things',
        access: 'public',
        response: Ok,
        status: 201,
        statuses: [200, 202],
        handler: ok,
      }),
    );

    expect(problems).toEqual([
      {
        where: 'post /things',
        problem: '`statuses` is read only when `status` is a function or the route has `send`',
      },
    ]);
    expect(Object.keys(paths['/things'].post.responses)).toEqual(['201', 'default']);
  });

  it('report a listed status that is not one, and leave it out', () => {
    const { problems, paths } = describeRoutes((api) =>
      api.route({
        method: 'get',
        path: '/things',
        access: 'public',
        response: Ok,
        status: () => 200,
        statuses: [99, 200, 2.5, 1000],
        handler: ok,
      }),
    );

    expect(problems.map(({ problem }) => problem)).toEqual([
      '99 is not a status',
      '2.5 is not a status',
      '1000 is not a status',
    ]);
    expect(Object.keys(paths['/things'].get.responses)).toEqual(['200', 'default']);
  });

  it('report a status function that does not list its statuses', () => {
    const { problems } = describeRoutes((api) =>
      api.route({
        method: 'get',
        path: '/ready',
        access: 'public',
        response: Ok,
        status: (result) => (result.ok ? 200 : 503),
        handler: ok,
      }),
    );

    expect(problems).toEqual([
      { where: 'get /ready', problem: 'status is a function, so the route must list `statuses`' },
    ]);
  });
});

describe('the failures', () => {
  const failuresOf = (register: (api: Api) => void, path: string, method = 'get') => {
    const { responses } = describeRoutes(register).paths[path][method];
    const codes = (status: string) => responses[status]?.['x-error-codes'] as string[] | undefined;
    return { responses: responses as Json, statuses: Object.keys(responses), codes };
  };

  it('of a public route with no input are only the ones any route can have', () => {
    const { statuses, responses } = failuresOf(open, '/open');

    expect(statuses).toEqual(['200', 'default']);
    expect(responses.default.content[JSON_TYPE].schema).toEqual(ERROR);
  });

  it('of a signed-in route add not signed in, not let in and sign-in being down', () => {
    const { statuses, codes } = failuresOf(mine, '/mine');

    expect(statuses).toEqual(['200', '401', '403', '503', 'default']);
    expect(codes('401')).toEqual(['unauthenticated']);
    expect(codes('403')).toEqual(['not_registered', 'email_not_verified', 'deactivated']);
    expect(codes('503')).toEqual(['auth_unavailable']);
  });

  it('of a route behind a permission add lacking the permission', () => {
    const { codes } = failuresOf(people, '/people');

    expect(codes('403')).toEqual([
      'forbidden',
      'not_registered',
      'email_not_verified',
      'deactivated',
    ]);
  });

  it('of a route with a path parameter add bad input', () => {
    const { statuses, codes } = failuresOf(person, '/people/{id}');

    expect(statuses).toEqual(['200', '400', '401', '403', '503', 'default']);
    expect(codes('400')).toEqual(['validation_failed']);
  });

  it('of a route with a path parameter and no shape for it still add bad input', () => {
    const { statuses } = failuresOf(
      (api) =>
        api.route({
          method: 'get',
          path: '/files/:name',
          access: 'public',
          response: Ok,
          handler: ok,
        }),
      '/files/{name}',
    );

    expect(statuses).toEqual(['200', '400', 'default']);
  });

  it('add the ones the route says its handler answers', () => {
    const { statuses, codes } = failuresOf(
      (api) =>
        api.route({
          method: 'put',
          path: '/people/:id',
          access: 'people.manage',
          params: ID,
          body: z.object({ email: z.string() }),
          response: Ok,
          errors: ['not_found', 'conflict', 'validation_failed'],
          handler: ok,
        }),
      '/people/{id}',
      'put',
    );

    expect(statuses).toEqual(['200', '400', '401', '403', '404', '409', '413', '503', 'default']);
    expect(codes('400')).toEqual(['validation_failed', 'bad_json']);
    expect(codes('404')).toEqual(['not_found']);
    expect(codes('409')).toEqual(['conflict']);
  });

  it('of a route with a query add bad input but not nothing found', () => {
    const { statuses } = failuresOf(
      (api) =>
        api.route({
          method: 'get',
          path: '/open',
          access: 'public',
          query: z.object({ q: z.string() }),
          response: Ok,
          handler: ok,
        }),
      '/open',
    );

    expect(statuses).toEqual(['200', '400', 'default']);
  });

  it('of a route with a body add JSON that cannot be read and a body that is too large', () => {
    const { codes } = failuresOf(addMember, '/org-units/{id}/members', 'post');

    expect(codes('400')).toEqual(['validation_failed', 'bad_json']);
    expect(codes('413')).toEqual(['payload_too_large']);
  });

  it('of a route that reads the body itself add one of the wrong kind, and nothing about JSON', () => {
    const { statuses, codes } = failuresOf(upload, '/upload', 'put');

    expect(codes('400')).toEqual(['validation_failed']);
    expect(statuses).not.toContain('413');
  });

  it('all answer in the one error shape and say which codes they carry', () => {
    const { responses } = failuresOf(mine, '/mine');

    expect(responses['401'].content[JSON_TYPE].schema).toEqual(ERROR);
    expect(responses['401'].description).toContain('`unauthenticated`');
  });

  it('tell the caller how to sign in when it is 401', () => {
    const { responses } = failuresOf(mine, '/mine');

    expect(responses['401'].headers).toEqual({
      'WWW-Authenticate': { schema: { type: 'string', const: 'Bearer' } },
    });
    expect(responses['403']).not.toHaveProperty('headers');
  });

  it('share a status with a success by offering both shapes', () => {
    const { responses, codes } = failuresOf(
      (api) =>
        api.route({
          method: 'get',
          path: '/sync',
          access: 'signed-in',
          response: Ok,
          status: (result) => (result.ok ? 200 : 503),
          statuses: [200, 503],
          handler: ok,
        }),
      '/sync',
    );

    expect(responses['503'].content[JSON_TYPE].schema.anyOf).toEqual([
      expect.objectContaining({ type: 'object' }),
      ERROR,
    ]);
    expect(codes('503')).toEqual(['auth_unavailable']);
  });
});

describe('what the document cannot say is reported, not thrown', () => {
  it('a shape with no JSON Schema form, by route and part', () => {
    const { problems, paths } = describeRoutes((api) =>
      api.route({
        method: 'get',
        path: '/totals',
        access: 'public',
        response: z.object({ total: z.bigint() }),
        handler: () => ({ total: 1n }),
      }),
    );

    expect(problems).toEqual([
      {
        where: 'getTotalsResponse.properties.total',
        problem: 'BigInt cannot be represented in JSON Schema',
      },
    ]);
    expect(paths['/totals'].get.responses['200']).toBeDefined();
  });

  const problemsOf = (spec: Partial<Parameters<Api['route']>[0]>, path = '/things') =>
    describeRoutes((api) =>
      api.route({ method: 'post', path, access: 'public', response: Ok, handler: ok, ...spec }),
    ).problems;

  it('a date in input that is not coerced, which no JSON value can satisfy', () => {
    expect(problemsOf({ body: z.object({ due: z.date() }) })).toEqual([
      {
        where: 'postThingsBody.properties.due',
        problem: 'a date in input must be z.coerce.date(): JSON carries a date as text',
      },
    ]);
  });

  it('a coerced date in input is fine', () => {
    expect(problemsOf({ body: z.object({ due: z.coerce.date() }) })).toEqual([]);
  });

  it('a body that is not an object or a list, which the helper refuses', () => {
    expect(problemsOf({ body: z.string() })).toEqual([
      {
        where: 'post /things',
        problem: 'the body must be an object or a list, the only JSON the helper reads',
      },
    ]);
  });

  it('text or a number that may also be null, which the helper refuses as well', () => {
    const refused = [expect.objectContaining({ where: 'post /things' })];

    expect(problemsOf({ body: z.string().nullable() })).toEqual(refused);
    expect(problemsOf({ body: z.union([z.string(), z.number()]) })).toEqual(refused);
  });

  it('a body with one choice the helper refuses, beside others it takes', () => {
    const refused = [expect.objectContaining({ where: 'post /things' })];
    const thing = z.object({ a: z.string() });

    expect(problemsOf({ body: z.union([z.string(), thing]) })).toEqual(refused);
    expect(problemsOf({ body: thing.nullable() })).toEqual(refused);
    expect(problemsOf({ body: z.union([thing, z.array(thing)]) })).toEqual([]);
  });

  it('a query that is not an object', () => {
    expect(problemsOf({ query: z.string() })).toEqual([
      { where: 'post /things', problem: 'the query shape must be an object' },
    ]);
  });

  it('a params field the path does not have', () => {
    expect(
      problemsOf({ params: z.object({ id: z.guid(), other: z.string() }) }, '/things/:id'),
    ).toEqual([{ where: 'post /things/:id', problem: 'params names other, not in the path' }]);
  });

  it.each([
    ['a choice', z.union([ID, z.object({ id: z.literal('me') })])],
    ['a record', z.record(z.string(), z.guid())],
  ])('params that are not one plain object: %s', (_what, params) => {
    expect(problemsOf({ params }, '/things/:id')).toEqual([
      {
        where: 'post /things/:id',
        problem: 'params must be one plain object, or its rules for each path value are lost',
      },
    ]);
  });

  it('params joined from two objects are fine, and keep their rules', () => {
    const params = z.intersection(ID, z.object({ role: z.enum(['admin', 'author']) }));
    const { problems, paths } = describeRoutes((api) =>
      api.route({
        method: 'get',
        path: '/people/:id/:role',
        access: 'public',
        params,
        response: Ok,
        handler: ok,
      }),
    );

    expect(problems).toEqual([]);
    expect(paths['/people/{id}/{role}'].get.parameters).toMatchObject([
      { name: 'id', schema: { format: 'uuid' } },
      { name: 'role', schema: { enum: ['admin', 'author'] } },
    ]);
  });

  it('a true-or-false read from text with a coercion that reads "false" as true', () => {
    expect(problemsOf({ query: z.object({ archived: z.coerce.boolean() }) })).toEqual([
      {
        where: 'postThingsQuery.properties.archived',
        problem: 'z.coerce.boolean() reads the text "false" as true; use z.stringbool()',
      },
    ]);
  });

  it('the same coercion in a JSON body is fine', () => {
    expect(problemsOf({ body: z.object({ archived: z.coerce.boolean() }) })).toEqual([]);
  });

  it('a path OpenAPI has no form for', () => {
    const { problems } = describeRoutes((api) =>
      api.route({
        method: 'get',
        path: '/files/*rest',
        access: 'public',
        response: Ok,
        handler: ok,
      }),
    );

    expect(problems).toEqual([
      { where: 'get /files/*rest', problem: 'the path has a part OpenAPI cannot describe' },
    ]);
  });

  it.each(['/files/:"odd-name"', String.raw`/files/\:name`])(
    'a path written %s, which Express reads and OpenAPI cannot',
    (path) => {
      const { problems } = describeRoutes((api) =>
        api.route({ method: 'get', path, access: 'public', response: Ok, handler: ok }),
      );

      expect(problems).toEqual([
        { where: `get ${path}`, problem: 'the path has a part OpenAPI cannot describe' },
      ]);
    },
  );

  it.each([
    ['$name', '/files/:$name', '/files/{$name}'],
    ['id$tail', '/files/:id$tail', '/files/{id$tail}'],
    ['größe', '/files/:größe/raw', '/files/{größe}/raw'],
  ])(
    'a parameter named %s is fine: the whole name is read, as Express reads it',
    (name, path, template) => {
      const { problems, paths } = describeRoutes((api) =>
        api.route({ method: 'get', path, access: 'public', response: Ok, handler: ok }),
      );

      expect(problems).toEqual([]);
      expect(paths[template].get.parameters).toMatchObject([{ name, in: 'path' }]);
    },
  );

  it.each(['toString', 'constructor'])('a parameter named %s without params is text', (name) => {
    const { problems, paths } = describeRoutes((api) =>
      api.route({
        method: 'get',
        path: `/files/:${name}`,
        access: 'public',
        response: Ok,
        handler: ok,
      }),
    );

    expect(problems).toEqual([]);
    expect(paths[`/files/{${name}}`].get.parameters[0].schema).toEqual({ type: 'string' });
  });

  it('one path under two parameter names, even for two methods', () => {
    const { problems } = describeRoutes((api) => {
      api.route({ method: 'get', path: '/a/:id', access: 'public', response: Ok, handler: ok });
      api.route({ method: 'patch', path: '/a/:who', access: 'public', response: Ok, handler: ok });
      api.route({ method: 'put', path: '/a/:id', access: 'public', response: Ok, handler: ok });
    });

    expect(problems).toEqual([
      {
        where: 'patch /a/:who',
        problem: 'another route has this path with another parameter name',
      },
    ]);
  });

  it('a rule whose permission is empty', () => {
    const { api } = testApp(open);
    const emptied = api.routes.map((route) => ({ ...route, access: { permission: '' } }));

    expect(describeAccess(emptied[0].access).kind).toBe('unknown');
    expect(describeAccess('').kind).toBe('unknown');
  });

  it('two routes that would get the same name', () => {
    const { problems } = describeRoutes((api) => {
      api.route({ method: 'get', path: '/org-units', access: 'public', response: Ok, handler: ok });
      api.route({ method: 'get', path: '/org/units', access: 'public', response: Ok, handler: ok });
    });

    expect(problems).toEqual([
      { where: 'get /org/units', problem: 'operation id getOrgUnits is already used' },
    ]);
  });

  it('a route that is in the list but was not made by the helper', () => {
    const { problems, paths } = describeRoutes(open);
    const stray = buildApiDocument([{ method: 'get', path: '/stray', access: 'public' }]);

    expect(problems).toEqual([]);
    expect(paths['/open']).toBeDefined();
    expect(stray.problems).toEqual([
      { where: 'get /stray', problem: 'the route has no shapes, so it was not added by api.route' },
    ]);
  });
});

describe('a shape used by two routes', () => {
  it('that names itself is held once and referred to twice', () => {
    const Unit = z.object({ name: z.string() }).meta({ id: 'DocumentTestUnit' });
    const { document, paths } = describeRoutes((api) => {
      api.route({
        method: 'get',
        path: '/a',
        access: 'public',
        response: Unit,
        handler: () => ({ name: 'a' }),
      });
      api.route({
        method: 'get',
        path: '/b',
        access: 'public',
        response: Unit,
        handler: () => ({ name: 'b' }),
      });
    });
    const ref = { $ref: '#/components/schemas/DocumentTestUnit' };

    expect(paths['/a'].get.responses['200'].content[JSON_TYPE].schema).toEqual(ref);
    expect(paths['/b'].get.responses['200'].content[JSON_TYPE].schema).toEqual(ref);
    expect(Object.keys(document.components.schemas)).toEqual(['DocumentTestUnit', 'Error']);
  });

  // A default makes a field optional to send and certain to come back, so the two differ.
  it('one way as an answer and the other way as a body is held once for each', () => {
    const Item = z.object({ n: z.number().default(1) }).meta({ id: 'DocumentTestItem' });
    const List = z.array(Item).meta({ id: 'DocumentTestList' });
    const { document, paths, problems } = describeRoutes((api) => {
      api.route({
        method: 'post',
        path: '/b',
        access: 'public',
        body: z.object({ list: List }),
        response: Ok,
        handler: ok,
      });
      api.route({
        method: 'get',
        path: '/a',
        access: 'public',
        response: z.object({ list: List }),
        handler: () => ({ list: [] }),
      });
    });
    const { schemas } = document.components;
    const answer = paths['/a'].get.responses['200'].content[JSON_TYPE].schema;
    const body = paths['/b'].post.requestBody.content[JSON_TYPE].schema;

    expect(problems).toEqual([]);
    expect(answer.properties.list).toEqual({ $ref: '#/components/schemas/DocumentTestList' });
    expect(schemas.DocumentTestList.items).toEqual({
      $ref: '#/components/schemas/DocumentTestItem',
    });
    expect(schemas.DocumentTestItem.required).toEqual(['n']);
    expect(body.properties.list).toEqual({ $ref: '#/components/schemas/DocumentTestListInput' });
    expect(schemas.DocumentTestListInput.items).toEqual({
      $ref: '#/components/schemas/DocumentTestItemInput',
    });
    expect(schemas.DocumentTestItemInput.required).toBeUndefined();
  });
});
