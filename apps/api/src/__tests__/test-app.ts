import express, { type Express } from 'express';
import { type Principal } from '../auth/principal.js';
import { errorHandler, notFound } from '../http/error-handler.js';
import { assignRequestId, type LogEntry } from '../http/request-context.js';
import { createApi, type Api, type Authenticate } from '../http/route.js';

export const PERSON: Principal = {
  id: '0b8f6a0e-6a55-4d0e-9d55-0d0f5f8f6a01',
  organisationId: '0b8f6a0e-6a55-4d0e-9d55-0d0f5f8f6a02',
  email: 'ada@example.test',
  displayName: 'Ada',
  roles: ['manager'],
  permissions: ['people.read', 'progress.read'],
};

export const signedInAs =
  (principal: Principal): Authenticate =>
  () =>
    Promise.resolve(principal);

export interface TestApp {
  app: Express;
  api: Api;
  logged: LogEntry[];
}

export function testApp(
  register: (api: Api) => void,
  authenticate: Authenticate = signedInAs(PERSON),
): TestApp {
  const logged: LogEntry[] = [];
  const log = (entry: LogEntry): void => {
    logged.push(entry);
  };
  const app = express();
  app.use(assignRequestId);
  const api = createApi(app, authenticate);
  register(api);
  app.use(notFound);
  app.use(errorHandler(log));
  return { app, api, logged };
}
