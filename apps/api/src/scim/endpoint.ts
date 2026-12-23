import {
  Router,
  type Express,
  type ErrorRequestHandler,
  type Request,
  type RequestHandler,
  type Response,
} from 'express';
import { ZodError } from 'zod';
import { type Database, type ScimActor } from '@open-lms/db';
import { reasonOf } from '../errors.js';
import { gaveWay, notFound, toApiError } from '../http/error-handler.js';
import { requestIdOf, requestLog, type Log } from '../http/request-context.js';
import { readBody } from '../http/body.js';
import { authenticateScim } from './auth.js';
import { registerDiscovery } from './discovery.js';
import { registerGroups } from './groups.js';
import { registerUsers } from './users.js';
import { ScimError, type ScimApi } from './protocol.js';

const MEDIA_TYPE = 'application/scim+json';
const BUSY = 503;
const RETRY_AFTER_SECONDS = '5';
const ERROR_SCHEMA = 'urn:ietf:params:scim:api:messages:2.0:Error';

function failure(err: unknown, log: Log): ScimError {
  if (err instanceof ScimError) {
    return err;
  }
  if (err instanceof ZodError) {
    return new ScimError(400, 'invalidValue', 'One or more attribute values are not valid');
  }
  const known = toApiError(err);
  // Not the 409 people get: to a directory that means a duplicate, which it does not send again.
  if (gaveWay(err)) {
    log({ level: 'warn', msg: 'SCIM request gave way', error: reasonOf(err) });
    return new ScimError(BUSY, undefined, known.message);
  }
  if (known.cause && known.status >= 500) {
    log({ level: 'error', msg: 'SCIM request failed', error: reasonOf(known.cause) });
  }
  const scimType = known.status === 400 ? 'invalidSyntax' : undefined;
  return new ScimError(known.status, scimType, known.message);
}

function answerError(log: Log): ErrorRequestHandler {
  return (err, _req, res, next) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    const { status, scimType, message } = failure(err, requestLog(log, res));
    if (status === 401) {
      res.set('WWW-Authenticate', 'Bearer');
    }
    if (status === BUSY) {
      res.set('Retry-After', RETRY_AFTER_SECONDS);
    }
    res
      .status(status)
      .type(MEDIA_TYPE)
      .json({ schemas: [ERROR_SCHEMA], status: String(status), scimType, detail: message });
  };
}

function answer(res: Response, status: number, result: unknown) {
  if (status === 204) {
    res.status(status).end();
    return;
  }
  const { meta } = result as { meta?: { location: string; version: string } };
  if (meta) {
    res.set('Location', meta.location).set('ETag', meta.version);
  }
  res.status(status).type(MEDIA_TYPE).json(result);
}

const noStore: RequestHandler = (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
};

function baseUrl(req: Request) {
  return `${req.protocol}://${req.host}${req.baseUrl}`;
}

// Like MCP, SCIM has its own wire format. The router authenticates every request, including
// discovery and unknown paths, before reading any body or trusting any supplied id.
export function mountScim(app: Express, db: () => Database, log: Log, publicUrl?: string): void {
  const router = Router();
  // First, so the answer to a refused token is not stored either.
  router.use(noStore);
  router.use(async (req, res, next) => {
    const token = await authenticateScim(db, req);
    res.locals.actor = {
      type: 'scim_token',
      id: token.id,
      organisationId: token.organisationId,
      requestId: requestIdOf(res),
    } satisfies ScimActor;
    next();
  });
  const api: ScimApi = {
    route(method, path, handler, status = 200) {
      router[method](path, async (req, res) => {
        const body =
          method === 'get' || method === 'delete' ? undefined : await readBody(req, res, 'scim');
        const result = await handler({
          db: db(),
          actor: res.locals.actor as ScimActor,
          baseUrl: publicUrl ?? baseUrl(req),
          ifMatch: req.get('If-Match'),
          params: req.params as Record<string, string>,
          query: req.query,
          body,
        });
        answer(res, status, result);
      });
    },
  };
  registerDiscovery(api);
  registerGroups(api);
  registerUsers(api);
  router.use(notFound);
  router.use(answerError(log));
  app.use('/scim/v2', router);
}
