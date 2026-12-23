import { type Request, type RequestHandler } from 'express';
import { type Log, requestIdOf } from '../../http/request-context.js';

function levelOf(status: number) {
  if (status >= 500) {
    return 'error';
  }
  return status >= 400 ? 'warn' : 'info';
}

/**
 * Writes a line for each request, saying what it was with `lineOf`. An address on the content
 * origin is never logged: it can hold a launch's secret, or say who the learner is.
 */
export const logRequests =
  (log: Log, lineOf: (req: Request) => string): RequestHandler =>
  (req, res, next) => {
    const started = performance.now();
    const msg = lineOf(req);
    res.on('finish', () => {
      const { statusCode: status } = res;
      const durationMs = Math.round(performance.now() - started);
      log({ level: levelOf(status), msg, reqId: requestIdOf(res), status, durationMs });
    });
    next();
  };
