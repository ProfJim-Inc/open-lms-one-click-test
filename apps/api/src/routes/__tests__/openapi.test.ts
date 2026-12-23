import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { signedInAs, PERSON, testApp } from '../../__tests__/test-app.js';
import { ApiError } from '../../errors.js';
import { type Api, type Authenticate } from '../../http/route.js';
import { buildApiDocument } from '../../openapi/document.js';
import { registerOpenApiRoutes } from '../openapi.js';

const Ok = z.object({ ok: z.boolean() });
const ok = () => ({ ok: true });
const noToken: Authenticate = () =>
  Promise.reject(new ApiError('unauthenticated', 'Sign in to continue'));

const withDocument = (
  more: (api: Api) => void = () => undefined,
  authenticate = signedInAs(PERSON),
) =>
  testApp((api) => {
    registerOpenApiRoutes(api);
    more(api);
  }, authenticate);

describe('GET /openapi.json', () => {
  it('asks to sign in', async () => {
    const res = await request(withDocument(undefined, noToken).app).get('/openapi.json');

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('unauthenticated');
  });

  it('answers any signed-in person, whatever they may do', async () => {
    const nobody = signedInAs({ ...PERSON, roles: [], permissions: [] });

    const res = await request(withDocument(undefined, nobody).app).get('/openapi.json');

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/^application\/json/);
  });

  it('sends the whole document, byte for byte as it was built', async () => {
    const { app, api } = withDocument((a) =>
      a.route({
        method: 'post',
        path: '/people/:id',
        access: 'people.manage',
        params: z.object({ id: z.guid() }),
        body: z.object({ name: z.string() }),
        response: Ok,
        handler: ok,
      }),
    );

    const res = await request(app).get('/openapi.json');

    expect(res.text).toBe(JSON.stringify(buildApiDocument(api.routes).document));
    expect(res.body.components.schemas.Error).toBeDefined();
    expect(res.body.paths['/people/{id}'].post['x-permission']).toBe('people.manage');
  });

  it('describes itself', async () => {
    const res = await request(withDocument().app).get('/openapi.json');

    expect(res.body.paths['/openapi.json'].get).toMatchObject({
      operationId: 'getOpenapiJson',
      'x-access': 'signed-in',
    });
  });

  it('shows a route that was added after it, with no other change', async () => {
    const { app } = withDocument((a) =>
      a.route({ method: 'get', path: '/later', access: 'audit.read', response: Ok, handler: ok }),
    );

    const res = await request(app).get('/openapi.json');

    expect(res.body.paths['/later'].get['x-permission']).toBe('audit.read');
  });

  // Every route is added before the server listens, so the first request sees them all.
  it('builds the document once, at the first request', async () => {
    const { app, api } = withDocument();

    await request(app).get('/openapi.json');
    api.route({ method: 'get', path: '/too-late', access: 'public', response: Ok, handler: ok });
    const res = await request(app).get('/openapi.json');

    expect(res.body.paths).not.toHaveProperty('/too-late');
  });
});
