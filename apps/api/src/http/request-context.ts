import { randomUUID } from 'node:crypto';
import { type ServerResponse } from 'node:http';
import { type NextFunction, type Request, type Response } from 'express';
import { type ScimActor } from '@open-lms/db';
import { type Logger } from '@open-lms/logger';

export interface LogEntry extends Record<string, unknown> {
  level: 'info' | 'warn' | 'error';
  msg: string;
}
export type Log = (entry: LogEntry) => void;

export const logTo =
  (logger: Logger): Log =>
  ({ level, msg, ...fields }) => {
    logger[level](fields, msg);
  };

export const silentLog: Log = () => undefined;

// An id from a proxy ends up in logs and in the answer, so only plain ones are kept.
const SAFE_ID = /^[\w-]{1,64}$/;

export const requestIdOf = (res: Response): string => res.locals.requestId as string;

/**
 * Gives each request an id, kept from a proxy when it is a plain one, and returns it in a header.
 * Setting `req.id` makes the shared logger use the same id as its `reqId` on every line.
 */
export function assignRequestId(req: Request, res: Response, next: NextFunction): void {
  const given = req.get('x-request-id');
  const requestId = given && SAFE_ID.test(given) ? given : randomUUID();
  res.locals.requestId = requestId;
  (req as Request & { id?: string }).id = requestId;
  res.set('x-request-id', requestId);
  next();
}

/** What the request line adds to the shared logger's: who called, when known. */
export function requestFields(_req: unknown, res: ServerResponse): Record<string, unknown> {
  const { userId, actor } = (res as Response).locals as { userId?: string; actor?: ScimActor };
  if (actor?.type === 'scim_token') {
    return { scimTokenId: actor.id };
  }
  return userId ? { userId } : {};
}

/** A handler's log: each line carries the request's id and, once signed in, who called. */
export function requestLog(log: Log, res: Response): Log {
  return (entry) => {
    log({ ...entry, reqId: requestIdOf(res), ...requestFields(undefined, res) });
  };
}
