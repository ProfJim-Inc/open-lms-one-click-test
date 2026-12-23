import { createLogger } from '@open-lms/logger';
import { captureLogs } from '@open-lms/logger/testing';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { PERSON, signedInAs } from './test-app.js';
import { createApp } from '../app.js';

function appWithLogs(authenticate = signedInAs(PERSON)) {
  const capture = captureLogs();
  const logger = createLogger({ service: 'api', destination: capture.stream });
  return { app: createApp({ logger, authenticate }), lines: capture.lines };
}

describe('API request logging', () => {
  it('logs each request through the app logger', async () => {
    const { app, lines } = appWithLogs();
    await request(app).get('/nowhere?token=abc');
    expect(lines()).toEqual([
      expect.objectContaining({
        service: 'api',
        method: 'GET',
        route: '/nowhere',
        status: 404,
        durationMs: expect.any(Number),
      }),
    ]);
  });

  it('keeps the health and readiness probes out of the logs', async () => {
    const { app, lines } = appWithLogs();
    await request(app).get('/health');
    await request(app).get('/ready');
    expect(lines()).toEqual([]);
  });

  it('answers the same with or without a logger', async () => {
    const { app } = appWithLogs();
    const [logged, plain] = await Promise.all([
      request(app).get('/health'),
      request(createApp()).get('/health'),
    ]);
    expect(logged.status).toBe(plain.status);
    expect(logged.body).toEqual(plain.body);
  });

  it('puts the request id from the answer, and who called, on the request line', async () => {
    const { app, lines } = appWithLogs();

    const res = await request(app).get('/me?token=secret');

    expect(lines()).toEqual([
      expect.objectContaining({
        route: '/me',
        status: 200,
        reqId: res.headers['x-request-id'],
        userId: PERSON.id,
      }),
    ]);
    expect(JSON.stringify(lines())).not.toContain('secret');
    expect(JSON.stringify(lines())).not.toContain(PERSON.email);
  });

  it('leaves out who called when nobody signed in', async () => {
    const { app, lines } = appWithLogs();
    await request(app).get('/nowhere');
    expect(lines()[0]).toMatchObject({ status: 404, reqId: expect.any(String) });
    expect(lines()[0]).not.toHaveProperty('userId');
  });

  it('writes why a request failed under the same request id, then the request line', async () => {
    const down = () => Promise.reject(new Error('connect ECONNREFUSED'));
    const { app, lines } = appWithLogs(down);

    const res = await request(app).get('/me');

    const reqId = res.headers['x-request-id'] as string;
    expect(res.status).toBe(500);
    expect(lines()).toEqual([
      expect.objectContaining({ level: 50, msg: 'request failed', reqId, code: 'internal' }),
      expect.objectContaining({ level: 50, route: '/me', status: 500, reqId }),
    ]);
  });
});
