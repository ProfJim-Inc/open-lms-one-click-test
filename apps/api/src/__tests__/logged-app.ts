import { ItemKind } from '@open-lms/contracts';
import { type Database } from '@open-lms/db';
import { createLogger, type Logger } from '@open-lms/logger';
import { captureLogs } from '@open-lms/logger/testing';
import express, { type Express } from 'express';
import { expect } from 'vitest';
import { z } from 'zod';
import { createApp, type AppOptions } from '../app.js';
import { errorHandler, notFound } from '../http/error-handler.js';
import { assignRequestId, logTo } from '../http/request-context.js';
import { createApi, type Authenticate } from '../http/route.js';
import { assembleContextPacket } from '../modules/context/assemble-context-packet.js';

export const DOMAIN_MESSAGES: readonly string[] = [
  'learner profile read',
  'context policy saved',
  'consent recorded',
  'context packet built',
  'context packet refused',
  'learner profile refused',
  'access refused',
  'consent refused',
  'launch issued',
  'launch refused',
  'launch context failed',
];

export const DEAL = {
  id: 'deal-42',
  title: 'Riverside renewal, stuck on price',
  url: 'https://crm.example.test/deals/42',
};
export const DOC = { id: 'doc-7', title: 'Riverside pricing proposal' };
export const RESULT_URL = 'https://lms.example.test/api/results';
const ATTEMPT_ID = '9a8b7c6d-5e4f-4a3b-9c2d-1e0f2a3b4c03';

export type Line = Record<string, unknown>;

export interface LoggedApp {
  app: Express;
  logger: Logger;
  lines: () => Line[];
}

/** The real app, writing to a captured logger. */
export function loggedApp(options: AppOptions): LoggedApp {
  const capture = captureLogs();
  const logger = createLogger({ service: 'api', destination: capture.stream });
  return { app: createApp({ ...options, logger }), logger, lines: capture.lines };
}

export const domainLines = (lines: Line[]): Line[] =>
  lines.filter((line) => DOMAIN_MESSAGES.includes(line.msg as string));

/** An info line as pino writes it: only these fields, the request's id and the caller. */
export const domainLine = (reqId: unknown, userId: string, msg: string, fields: Line): Line => ({
  level: 30,
  time: expect.any(Number),
  service: 'api',
  reqId,
  userId,
  ...fields,
  msg,
});

const LaunchBody = z.object({ itemId: z.uuid(), installMode: z.string() });

/**
 * A stand-in for the launch route (7.4), from before it existed: a handler that hands its own
 * `log` to the assembler, the way the real one does.
 */
export function launchApp(db: Database, authenticate: Authenticate, logger: Logger): Express {
  const app = express();
  app.use(assignRequestId);
  const api = createApi(app, authenticate, logTo(logger));
  api.route({
    method: 'post',
    path: '/test/launch',
    access: 'signed-in',
    body: LaunchBody,
    response: z.object({ ok: z.boolean() }),
    handler: async ({ principal, body, log }) => {
      const result = await assembleContextPacket(db, {
        organisationId: principal.organisationId,
        userId: principal.id,
        item: { id: body.itemId, kind: ItemKind.enum.coach },
        attemptId: ATTEMPT_ID,
        resultUrl: RESULT_URL,
        records: { deals: [DEAL], docs: [DOC] },
        now: new Date(),
        installMode: body.installMode,
        log,
      });
      return { ok: result.ok };
    },
  });
  app.use(notFound);
  app.use(errorHandler(logTo(logger)));
  return app;
}
