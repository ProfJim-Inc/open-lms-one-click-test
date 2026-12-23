import { readFileSync } from 'node:fs';
import { Validator } from '@seriousme/openapi-schema-validator';
import { Ajv2020 } from 'ajv/dist/2020.js';
import { type Express } from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { testLaunchKey } from '../../__tests__/launch-key.js';
import { PERSON, signedInAs, testApp } from '../../__tests__/test-app.js';
import { createApp } from '../../app.js';
import { ApiError } from '../../errors.js';
import { shapesOf } from '../../http/route-shapes.js';
import { type Authenticate, type RouteInfo } from '../../http/route.js';
import { secretBox } from '../../modules/connectors/secret-box.js';
import { unsafeValues } from './unsafe-values.js';
import { NO_BODY } from '../answers.js';
import { buildApiDocument } from '../document.js';
import { describePath } from '../path.js';

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const JSON_TYPE = 'application/json';
const GUIDE = '../../../../../docs/api-document.md';
const up = () => Promise.resolve(true);
const down = () => Promise.resolve(false);
const noToken: Authenticate = () =>
  Promise.reject(new ApiError('unauthenticated', 'Sign in to continue'));

const routesOf = (server: Express) => server.locals.routes as RouteInfo[];
// With every setting that adds a route, so a route some installs lack is described too.
const { key: launchKey } = await testLaunchKey();
const connectors = { box: secretBox(Buffer.alloc(32)) };
const server = createApp({
  authenticate: signedInAs(PERSON),
  readiness: { database: up, storage: up },
  launchKey,
  connectors,
});
const routes = routesOf(server);
const { document, problems } = buildApiDocument(routes);
const paths = document.paths as Json;
const operationOf = (route: RouteInfo): Json | undefined =>
  paths[describePath(route.path).template]?.[route.method];

describe('the document of the real app', () => {
  it('has nothing it could not say truthfully', () => {
    expect(problems).toEqual([]);
  });

  // SCIM has its own standard schema (RFC 7643), and /mcp speaks MCP; neither is an api.route.
  it('describes the routes made with api.route, the SCIM token routes among them, and no other', () => {
    const all = Object.keys(paths);
    expect(all.filter((path) => path.startsWith('/scim') || path.startsWith('/mcp'))).toEqual([]);
    expect(paths['/admin/scim/tokens']).toHaveProperty('get');
    expect(paths['/admin/scim/tokens']).toHaveProperty('post');
    expect(paths['/admin/scim/tokens/{id}']).toHaveProperty('delete');
  });

  it('describes the launch key set, which only an install with a launch key serves', () => {
    expect(paths['/.well-known/jwks.json'].get).toMatchObject({
      'x-access': 'public',
      security: [],
    });
  });

  it('has the same public routes as the list in docs/api-document.md', () => {
    const guide = readFileSync(new URL(GUIDE, import.meta.url), 'utf8');
    const [, list] = guide.split(/### Routes anyone may call\r?\n/);
    const written = [...list.split('\n#')[0].matchAll(/^- `([^`]+)`/gm)].map((line) => line[1]);
    const open = Object.keys(paths).filter((path) =>
      Object.values(paths[path] as Json).some((operation) => operation['x-access'] === 'public'),
    );

    expect(written.sort()).toEqual(open.sort());
  });

  it('says when a permission may also be held over one unit', () => {
    const overOne = routes
      .filter((r) => typeof r.access === 'object' && 'over' in r.access)
      .map(operationOf);

    expect(overOne.length).toBeGreaterThan(0);
    for (const operation of overOne) {
      expect(operation?.['x-permission-over']).toBe('unit');
      expect(operation?.description).toContain('held over the organisation or over one unit');
    }
  });

  it('names every permission that opens the overview', () => {
    expect(paths['/admin/overview'].get).toMatchObject({
      'x-access': 'any-permission',
      'x-any-permission': [
        { permission: 'people.read', over: 'unit' },
        { permission: 'progress.read', over: 'unit' },
        { permission: 'courses.manage' },
      ],
    });
  });

  it('has every route exactly once', () => {
    const documented = Object.entries(paths).flatMap(([path, methods]) =>
      Object.keys(methods as Json).map((method) => `${method} ${path}`),
    );
    const declared = routes.map((r) => `${r.method} ${describePath(r.path).template}`);

    expect(documented.sort()).toEqual(declared.sort());
    expect(new Set(documented).size).toBe(routes.length);
    expect(routes.length).toBeGreaterThan(0);
  });

  it.each(routes)('says who may call $method $path', (route) => {
    const operation = operationOf(route) as Json;
    const rule = route.access;

    expect(operation.security).toEqual(rule === 'public' ? [] : [{ bearer: [] }]);
    if (typeof rule === 'object' && 'anyOf' in rule) {
      const permissions = rule.anyOf.map((r) => (typeof r === 'string' ? r : r.permission));
      expect(operation['x-access']).toBe('any-permission');
      expect(operation['x-any-permission'].map((r: Json) => r.permission)).toEqual(permissions);
      return;
    }
    const named = typeof rule === 'string' ? rule : rule.permission;
    const expected = named === 'public' || named === 'signed-in' ? named : 'permission';
    expect(operation['x-access']).toBe(expected);
    expect(operation['x-permission']).toBe(expected === 'permission' ? named : undefined);
  });

  it.each(routes)('has the input of $method $path', (route) => {
    const operation = operationOf(route) as Json;
    const shapes = shapesOf(route);
    const inPath = (operation.parameters ?? []).filter((p: Json) => p.in === 'path');
    const inQuery = (operation.parameters ?? []).filter((p: Json) => p.in === 'query');

    expect(inPath.map((p: Json) => p.name)).toEqual(describePath(route.path).parameters);
    expect(inQuery.length > 0).toBe(shapes?.query !== undefined);
    const read = shapes?.body ? JSON_TYPE : shapes?.rawBody;
    expect(Object.keys(operation.requestBody?.content ?? {})).toEqual(read ? [read] : []);
  });

  const inJson = routes.filter((route) => !shapesOf(route)?.send);

  it.each(inJson)('has the answers of $method $path', (route) => {
    const { responses } = operationOf(route) as Json;
    const shapes = shapesOf(route);
    const promised = shapes?.statuses ?? [typeof shapes?.status === 'number' ? shapes.status : 200];

    for (const status of promised) {
      if (NO_BODY.includes(status)) {
        expect(responses[status].content).toBeUndefined();
      } else {
        expect(responses[status].content[JSON_TYPE].schema).toBeDefined();
      }
    }
    expect(responses.default.content[JSON_TYPE].schema).toEqual({
      $ref: '#/components/schemas/Error',
    });
    expect('401' in responses).toBe(route.access !== 'public');
  });

  it('takes a part of a video as raw bytes, and plays a video as video', () => {
    const part = paths['/video-uploads/{uploadId}/parts/{partNumber}'].put;
    expect(part.requestBody).toEqual({
      required: true,
      content: { 'application/octet-stream': {} },
    });
    const { responses } = paths['/media/videos/{token}'].get;
    expect(responses['206'].content).toEqual({ 'video/mp4': {}, 'video/webm': {} });
    expect(responses['416']).toEqual({ description: 'Range Not Satisfiable' });
    expect(responses['403']['x-error-codes']).toEqual(['playback_expired']);
  });

  it('gives the deleted-group answer no body, as the route sends none', () => {
    expect(paths['/groups/{id}'].delete.responses['204']).toEqual({ description: 'No Content' });
  });

  // `errors` is written by hand on a route, so the ones the real app has are pinned here.
  it.each(['/me/profile', '/admin/learners/{userId}/profile'])(
    'lists nothing found for %s, which its handler answers',
    (path) => {
      expect(paths[path].get.responses['404']['x-error-codes']).toEqual(['not_found']);
    },
  );

  it('lists what connecting a provider can fail with', () => {
    const { responses } = paths['/admin/connector-apps/{provider}'].put;
    expect(responses['404']['x-error-codes']).toEqual(['not_found']);
    const finish = paths['/me/connectors/finish'].post.responses;
    expect(JSON.stringify(finish)).toContain('the connected system did not answer.');
    for (const status of ['400', '403', '404', '409']) {
      expect(finish).toHaveProperty(status);
    }
  });

  it.each(['scorm', 'cmi5'])('has the %s upload as a zip file, with its refusals', (kind) => {
    const { requestBody, responses } = paths[`/courses/{courseId}/${kind}-package`].put;

    expect(requestBody).toEqual({ required: true, content: { 'application/zip': {} } });
    expect(responses['404']['x-error-codes']).toEqual(['not_found']);
    expect(responses['409']['x-error-codes']).toEqual(['conflict']);
    expect(responses['413']['x-error-codes']).toEqual(['payload_too_large']);
    expect(responses['422']['x-error-codes']).toEqual(['package_refused']);
    expect(responses['503']['x-error-codes']).toContain('content_unavailable');
  });

  it('says a new item may find its module or its course full', () => {
    const { responses } = paths['/courses/{courseId}/modules/{moduleId}/scorm-package'].post;
    expect(responses['409']['x-error-codes']).toEqual(['conflict', 'module_full', 'course_full']);
  });

  it('is valid OpenAPI 3.1', async () => {
    const result = await new Validator().validate(JSON.parse(JSON.stringify(document)));

    expect(result.errors).toBeUndefined();
    expect(result.valid).toBe(true);
    expect(document.openapi).toMatch(/^3\.1\./);
  });

  it('would be refused if an answer had no description, which OpenAPI requires', async () => {
    const broken = JSON.parse(JSON.stringify(document)) as Json;
    delete broken.paths['/health'].get.responses['200'].description;

    const result = await new Validator().validate(broken);

    expect(result.valid).toBe(false);
  });

  it('refers only to shapes it holds', () => {
    const refs = [...JSON.stringify(document).matchAll(/"\$ref":"([^"]+)"/g)].map((m) => m[1]);
    const held = Object.keys(document.components.schemas).map((n) => `#/components/schemas/${n}`);

    expect(refs.length).toBeGreaterThan(0);
    expect(refs.filter((ref) => !held.includes(ref))).toEqual([]);
  });

  it('carries no example that looks like a real address or a token', () => {
    expect(unsafeValues(document)).toEqual([]);
  });

  it('is the same, byte for byte, each time it is built', () => {
    const again = buildApiDocument(routesOf(createApp({ launchKey, connectors }))).document;

    expect(JSON.stringify(again)).toBe(JSON.stringify(document));
  });

  it('is the same whatever order the routes were added in', () => {
    const backwards = buildApiDocument([...routes].reverse()).document;

    expect(JSON.stringify(backwards)).toBe(JSON.stringify(document));
  });
});

describe('an example that looks real', () => {
  it('reaches the document, where the check finds it', () => {
    const { api } = testApp((a) =>
      a.route({
        method: 'get',
        path: '/people',
        access: 'people.read',
        response: z.object({ email: z.string().meta({ examples: ['pat@northwind-traders.com'] }) }),
        handler: () => ({ email: 'x' }),
      }),
    );

    expect(unsafeValues(buildApiDocument(api.routes).document)).toEqual([
      'pat@northwind-traders.com',
    ]);
  });
});

// The document is only worth having if the API really answers the way it says.
describe('what the API really answers matches the document', () => {
  const ajv = new Ajv2020({ strict: false, validateFormats: false, allErrors: true });

  function mismatch(method: string, path: string, res: request.Response): unknown {
    const answer =
      paths[path][method].responses[res.status] ?? paths[path][method].responses.default;
    const schema = answer.content[JSON_TYPE].schema as Json;
    const validate = ajv.compile({ ...schema, components: document.components });
    return validate(res.body) ? null : validate.errors;
  }

  it.each([
    ['get', '/health', 200, server],
    ['get', '/ready', 200, server],
    ['get', '/ready', 503, createApp({ readiness: { database: up, storage: down } })],
    ['get', '/me', 200, server],
    ['get', '/me', 401, createApp({ authenticate: noToken })],
    ['get', '/me', 503, createApp()],
    ['get', '/openapi.json', 200, server],
    ['get', '/openapi.json', 401, createApp({ authenticate: noToken })],
  ] as const)('%s %s answering %i', async (method, path, status, app) => {
    const res = await request(app)[method](path);

    expect(res.status).toBe(status);
    expect(Object.keys(paths[path][method].responses)).toContain(String(status));
    expect(mismatch(method, path, res)).toBeNull();
  });

  it('catches an answer that does not match', async () => {
    const res = await request(server).get('/health');
    res.body = { status: 'ok' };

    expect(mismatch('get', '/health', res)).not.toBeNull();
  });

  it('holds for a failure of a kind no route lists, such as a server fault', async () => {
    const res = await request(
      createApp({ authenticate: () => Promise.reject(new Error('boom')) }),
    ).get('/me');

    expect(res.status).toBe(500);
    expect(mismatch('get', '/me', res)).toBeNull();
  });
});
