import { randomBytes } from 'node:crypto';
import express, { type Express } from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createLogger } from '../create-logger.js';
import { httpLogger } from '../http-logger.js';
import { captureLogs } from '../testing.js';

function appWithLogs(): { app: Express; lines: () => Record<string, unknown>[] } {
  const capture = captureLogs();
  const app = express();
  app.use(httpLogger(createLogger({ service: 'test', destination: capture.stream })));
  app.use(express.json());
  app.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });
  app.get('/courses/:id', (_req, res) => {
    res.json({ id: 'c1' });
  });
  app.post('/learners', (_req, res) => {
    res.status(201).json({ id: 'l1' });
  });
  app.get('/boom', () => {
    throw new Error('boom');
  });
  return { app, lines: capture.lines };
}

describe('httpLogger', () => {
  it('writes one line with method, route, status and duration', async () => {
    const { app, lines } = appWithLogs();
    await request(app).get('/courses/c1?q=secret');
    expect(lines()).toHaveLength(1);
    expect(lines()[0]).toMatchObject({ method: 'GET', route: '/courses/:id', status: 200 });
    expect(lines()[0]?.durationMs).toEqual(expect.any(Number));
  });

  it('never logs the request body, headers or query', async () => {
    const { app, lines } = appWithLogs();
    await request(app)
      .post('/learners')
      .set('authorization', 'Bearer secret')
      .send({ email: 'a@example.org' });
    const raw = JSON.stringify(lines());
    expect(lines()[0]).toMatchObject({ method: 'POST', route: '/learners', status: 201 });
    expect(raw).not.toContain('a@example.org');
    expect(raw).not.toContain('Bearer');
    expect(lines()[0]).not.toHaveProperty('req');
    expect(lines()[0]).not.toHaveProperty('res');
  });

  it('logs the path of an unmatched request without its query', async () => {
    const { app, lines } = appWithLogs();
    await request(app).get('/missing?token=abc');
    expect(lines()[0]).toMatchObject({ route: '/missing', status: 404, level: 40 });
  });

  // A mistyped address is no route, so its path is logged as it came: a working token must not be.
  it.each([
    ['/invites/open/TOKEN/x', '/invites/open/[Redacted]/x'],
    ['/invite/TOKEN', '/invite/[Redacted]'],
    ['/s/TOKEN/index.html', '/s/[Redacted]/index.html'],
  ])('keeps the token of an unmatched %s out of the line', async (path, logged) => {
    const token = randomBytes(32).toString('base64url');
    const { app, lines } = appWithLogs();

    await request(app).get(path.replace('TOKEN', token));

    expect(lines()[0]).toMatchObject({ route: logged, status: 404 });
    expect(JSON.stringify(lines())).not.toContain(token);
  });

  it('logs a failing request at error level', async () => {
    const { app, lines } = appWithLogs();
    await request(app).get('/boom');
    expect(lines()[0]).toMatchObject({ route: '/boom', status: 500, level: 50 });
  });

  it('skips probe routes', async () => {
    const { app, lines } = appWithLogs();
    await request(app).get('/health');
    expect(lines()).toEqual([]);
  });

  it('adds the fields a caller gives, read when the request ends', async () => {
    const capture = captureLogs();
    const logger = createLogger({ service: 'test', destination: capture.stream });
    const app = express();
    app.use(httpLogger(logger, (_req, res) => ({ seenStatus: res.statusCode, requestId: 'r-1' })));
    app.post('/learners', (_req, res) => {
      res.status(201).json({ id: 'l1' });
    });

    await request(app).post('/learners');

    expect(capture.lines()).toEqual([
      expect.objectContaining({
        route: '/learners',
        status: 201,
        seenStatus: 201,
        requestId: 'r-1',
      }),
    ]);
  });
});
