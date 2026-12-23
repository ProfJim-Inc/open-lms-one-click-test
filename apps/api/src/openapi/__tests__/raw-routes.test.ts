import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { testApp } from '../../__tests__/test-app.js';
import { type Api } from '../../http/route.js';
import { buildApiDocument } from '../document.js';

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const Ok = z.object({ ok: z.boolean() });
const ok = () => ({ ok: true });
const send = () => Promise.resolve();
const ERROR = { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } };

function describeRoute(register: (api: Api) => void) {
  const { document, problems } = buildApiDocument(testApp(register).api.routes);
  const operation = Object.values((document.paths as Json)['/file'] as Json)[0] as Json;
  return { operation, problems: problems.map(({ problem }) => problem) };
}

const file = { path: '/file', access: 'public', response: Ok, handler: ok } as const;

describe('a route that reads its body raw', () => {
  it('names the media type, and asks for a body', () => {
    const { operation, problems } = describeRoute((api) =>
      api.route({ ...file, method: 'put', rawBody: 'application/octet-stream' }),
    );

    expect(operation.requestBody).toEqual({
      required: true,
      content: { 'application/octet-stream': {} },
    });
    expect(problems).toEqual([]);
  });

  it('is reported when it has a JSON body too', () => {
    const { problems } = describeRoute((api) =>
      api.route({ ...file, method: 'put', body: Ok, rawBody: 'application/octet-stream' }),
    );

    expect(problems).toEqual([
      'a route reads its body as JSON (`body`) or raw (`rawBody`), not both',
    ]);
  });
});

describe('a route that sends something other than JSON', () => {
  it('has its media types on a success only, and its failures in the error shape', () => {
    const { operation, problems } = describeRoute((api) =>
      api.route({
        ...file,
        method: 'get',
        send,
        sends: ['image/png'],
        statuses: [200, 304, 416],
        errors: ['not_found'],
      }),
    );

    expect(operation.responses['200']).toEqual({ description: 'OK', content: { 'image/png': {} } });
    expect(operation.responses['304']).toEqual({ description: 'Not Modified' });
    expect(operation.responses['416']).toEqual({ description: 'Range Not Satisfiable' });
    expect(operation.responses['404'].content).toEqual(ERROR);
    expect(operation.responses.default.content).toEqual(ERROR);
    expect(problems).toEqual([]);
  });

  it('is reported when it lists neither its statuses nor its media types', () => {
    const { problems } = describeRoute((api) => api.route({ ...file, method: 'get', send }));

    expect(problems).toEqual([
      'the route has `send`, so the route must list `statuses`',
      'the route has `send`, so it must list its media types in `sends`',
    ]);
  });
});
