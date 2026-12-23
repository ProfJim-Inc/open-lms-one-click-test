import { Ajv2020 } from 'ajv/dist/2020.js';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { PERSON, signedInAs, testApp } from '../../__tests__/test-app.js';
import { ApiError } from '../../errors.js';
import { type Authenticate } from '../../http/route.js';
import { buildApiDocument } from '../document.js';

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const ID = '0b8f6a0e-6a55-4d0e-9d55-0d0f5f8f6a09';
const GONE = '0b8f6a0e-6a55-4d0e-9d55-0d0f5f8f6a00';
const noToken: Authenticate = () =>
  Promise.reject(new ApiError('unauthenticated', 'Sign in to continue'));
const withoutPermission = signedInAs({ ...PERSON, roles: [], permissions: [] });

// One route with every kind of input, behind a permission: the real app has none yet.
function thingsApp(authenticate = signedInAs(PERSON)) {
  return testApp((api) => {
    api.route({
      method: 'patch',
      path: '/things/:id',
      access: 'people.read',
      params: z.object({ id: z.guid() }),
      query: z.object({ notify: z.stringbool().default(false) }),
      body: z.object({ name: z.string().min(1) }),
      response: z.object({ id: z.guid(), name: z.string(), notified: z.boolean() }),
      errors: ['not_found'],
      handler: ({ params, query, body }) => {
        if (params.id === GONE) {
          throw new ApiError('not_found', 'There is no such thing');
        }
        return { id: params.id, name: body.name, notified: query.notify };
      },
    });
  }, authenticate);
}

const { document } = buildApiDocument(thingsApp().api.routes);
const { responses } = (document.paths as Json)['/things/{id}'].patch;
const ajv = new Ajv2020({ strict: false, validateFormats: false, allErrors: true });

function mismatch(res: request.Response): unknown {
  const schema = responses[res.status].content['application/json'].schema as Json;
  const validate = ajv.compile({ ...schema, components: document.components });
  return validate(res.body) ? null : validate.errors;
}

const patch = (app = thingsApp().app, id = ID) =>
  request(app).patch(`/things/${id}`).set('content-type', 'application/json');

describe('a route with a path value, a query, a body and a permission answers as documented', () => {
  it('when all is well', async () => {
    const res = await patch().query({ notify: 'true' }).send({ name: 'Ada' });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ id: ID, name: 'Ada', notified: true });
    expect(mismatch(res)).toBeNull();
  });

  it.each([
    ['a path value of the wrong shape', () => patch(undefined, 'not-an-id').send({ name: 'Ada' })],
    [
      'a query value of the wrong shape',
      () => patch().query({ notify: 'perhaps' }).send({ name: 'A' }),
    ],
    ['a body of the wrong shape', () => patch().send({ name: '' })],
    ['a body that is not JSON', () => patch().send('{"name": ')],
    ['a body that is too large', () => patch().send({ name: 'x'.repeat(1_100_000) })],
    ['no sign-in', () => patch(thingsApp(noToken).app).send({ name: 'Ada' })],
    ['no permission', () => patch(thingsApp(withoutPermission).app).send({ name: 'Ada' })],
    [
      'a failure of the handler that the route listed',
      () => patch(undefined, GONE).send({ name: 'A' }),
    ],
  ])('for %s', async (_what, send) => {
    const res = await send();

    expect(Object.keys(responses)).toContain(String(res.status));
    expect(responses[res.status]['x-error-codes']).toContain(res.body.error.code);
    expect(mismatch(res)).toBeNull();
  });

  it('with these failures, each under the status the API really sends', async () => {
    const answered = async (send: () => request.Test) => {
      const res = await send();
      return `${res.status} ${res.body.error.code}`;
    };

    expect(await answered(() => patch(undefined, 'not-an-id').send({ name: 'Ada' }))).toBe(
      '400 validation_failed',
    );
    expect(await answered(() => patch().send('{"name": '))).toBe('400 bad_json');
    expect(await answered(() => patch().send({ name: 'x'.repeat(1_100_000) }))).toBe(
      '413 payload_too_large',
    );
    expect(await answered(() => patch(thingsApp(noToken).app).send({ name: 'Ada' }))).toBe(
      '401 unauthenticated',
    );
    expect(await answered(() => patch(thingsApp(withoutPermission).app).send({ name: 'A' }))).toBe(
      '403 forbidden',
    );
    expect(await answered(() => patch(undefined, GONE).send({ name: 'Ada' }))).toBe(
      '404 not_found',
    );
  });

  it('and the document lists exactly these statuses', () => {
    expect(Object.keys(responses)).toEqual([
      '200',
      '400',
      '401',
      '403',
      '404',
      '413',
      '503',
      'default',
    ]);
  });
});
