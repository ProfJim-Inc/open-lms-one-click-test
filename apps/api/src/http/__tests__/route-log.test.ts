import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { PERSON, signedInAs } from '../../__tests__/test-app.js';
import { errorHandler } from '../error-handler.js';
import { assignRequestId, type Log, type LogEntry } from '../request-context.js';
import { createApi, type Access, type Api } from '../route.js';

const Ok = z.object({ ok: z.boolean() });

function appLoggingTo(log: Log | undefined, register: (api: Api) => void) {
  const app = express();
  app.use(assignRequestId);
  register(createApi(app, signedInAs(PERSON), log));
  app.use(errorHandler(() => undefined));
  return app;
}

const writesOneLine = (access: Access) => (api: Api) =>
  api.route({
    method: 'post',
    path: '/thing',
    access,
    response: Ok,
    handler: ({ log }) => {
      log({ level: 'info', msg: 'thing done', thingId: 't-1' });
      return { ok: true };
    },
  });

function recorded() {
  const entries: LogEntry[] = [];
  const log: Log = (entry) => {
    entries.push(entry);
  };
  return { entries, log };
}

describe('the log a route handler gets', () => {
  it('puts the request id and the caller on every line it writes', async () => {
    const { entries, log } = recorded();

    const res = await request(appLoggingTo(log, writesOneLine('signed-in'))).post('/thing');

    expect(res.status).toBe(200);
    expect(entries).toEqual([
      {
        level: 'info',
        msg: 'thing done',
        thingId: 't-1',
        reqId: res.headers['x-request-id'],
        userId: PERSON.id,
      },
    ]);
  });

  it('leaves out the caller on a public route, where nobody signed in', async () => {
    const { entries, log } = recorded();

    const res = await request(appLoggingTo(log, writesOneLine('public'))).post('/thing');

    expect(entries).toEqual([
      { level: 'info', msg: 'thing done', thingId: 't-1', reqId: res.headers['x-request-id'] },
    ]);
  });

  it('is silent when the api was given no log', async () => {
    const res = await request(appLoggingTo(undefined, writesOneLine('signed-in'))).post('/thing');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });
});
