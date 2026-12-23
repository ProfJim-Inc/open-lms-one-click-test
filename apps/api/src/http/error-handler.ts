import { type ErrorRequestHandler, type RequestHandler } from 'express';
import { type ErrorBody } from '@open-lms/contracts';
import { faultOf } from '@open-lms/db';
import { ApiError, framesOf, reasonOf } from '../errors.js';
import { requestIdOf, type Log } from './request-context.js';

export const notFound: RequestHandler = (_req, _res, next) => {
  next(new ApiError('not_found', 'There is nothing at this address'));
};

// The router marks a path it could not decode this way. Body errors are mapped where the body
// is read, so nothing a handler throws is mistaken for a fault in the request.
function fromRouter(err: unknown): ApiError | undefined {
  if (err instanceof URIError && (err as { status?: unknown }).status === 400) {
    return new ApiError('validation_failed', 'The address could not be read');
  }
  return undefined;
}

// Postgres stopped the statement to let another change through: a lock it waited too long for,
// a deadlock, or a snapshot that went stale. Nothing was written, and asking again is the cure.
const GAVE_WAY = new Set(['55P03', '40P01', '40001']);

export const gaveWay = (err: unknown): boolean => GAVE_WAY.has(faultOf(err).code ?? '');

function fromDatabase(err: unknown): ApiError | undefined {
  if (!gaveWay(err)) {
    return undefined;
  }
  const message = 'Another change is being made right now. Try again.';
  return new ApiError('conflict', message, undefined, { cause: err });
}

/** What the caller is told about a failure: an `ApiError` as it is, anything else as internal. */
export function toApiError(err: unknown): ApiError {
  if (err instanceof ApiError) {
    return err;
  }
  return (
    fromRouter(err) ??
    fromDatabase(err) ??
    new ApiError('internal', 'Something went wrong', undefined, { cause: err })
  );
}

/** Answers every failure in one shape. Only what an `ApiError` says reaches the caller. */
export function errorHandler(log: Log): ErrorRequestHandler {
  return function answerError(err, _req, res, next) {
    const known = toApiError(err);
    const requestId = requestIdOf(res);
    if (known.cause !== undefined && !res.locals.mcpChallenge) {
      const failed = known.status >= 500;
      const stack = failed ? framesOf(known.cause) : undefined;
      log({
        level: failed ? 'error' : 'info',
        msg: 'request failed',
        reqId: requestId,
        code: known.code,
        error: reasonOf(known.cause),
        ...(stack ? { stack } : {}),
      });
    }
    if (res.headersSent) {
      next(err);
      return;
    }
    res.set('Cache-Control', 'no-store');
    if (known.status === 401 && !res.get('WWW-Authenticate')) {
      res.set('WWW-Authenticate', res.locals.mcpChallenge ?? 'Bearer');
    }
    const body: ErrorBody = {
      error: { code: known.code, message: known.message, details: known.details, requestId },
    };
    res.status(known.status).json(body);
  };
}
