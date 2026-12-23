import { type IncomingMessage, type ServerResponse } from 'node:http';
import { type Logger } from 'pino';
import { pinoHttp, type HttpLogger } from 'pino-http';
import { hidden } from './span-redaction.js';

// Orchestrators poll these every few seconds; a line per poll would drown real traffic.
const PROBE_PATHS: ReadonlySet<string> = new Set(['/health', '/ready']);

interface RoutedRequest extends IncomingMessage {
  originalUrl?: string;
  baseUrl?: string;
  route?: { path?: unknown };
}

const pathOf = (req: RoutedRequest): string => (req.originalUrl ?? req.url ?? '').split('?')[0];

/** The matched route pattern, so ids stay out of the logs; the bare path when nothing matched. */
function routeOf(req: RoutedRequest): string {
  const pattern = req.route?.path;
  // A path nothing matched is written as it came, so a link's token in it is taken out first.
  return typeof pattern === 'string' ? `${req.baseUrl ?? ''}${pattern}` : hidden(pathOf(req));
}

function summary(req: RoutedRequest, res: ServerResponse, durationMs: number) {
  return { method: req.method, route: routeOf(req), status: res.statusCode, durationMs };
}

function levelFor(
  _req: IncomingMessage,
  res: ServerResponse,
  err?: Error,
): 'info' | 'warn' | 'error' {
  if (err || res.statusCode >= 500) {
    return 'error';
  }
  return res.statusCode >= 400 ? 'warn' : 'info';
}

/** Extra fields for the request line, read when the request ends (a request id, who called). */
export type RequestFields = (req: IncomingMessage, res: ServerResponse) => Record<string, unknown>;

/** One line per finished request: method, route, status and duration. Never bodies or headers. */
export function httpLogger(logger: Logger, fields?: RequestFields): HttpLogger {
  return pinoHttp({
    logger,
    ...(fields ? { customProps: fields } : {}),
    quietReqLogger: true,
    quietResLogger: true,
    autoLogging: { ignore: (req) => PROBE_PATHS.has(pathOf(req)) },
    customLogLevel: levelFor,
    customSuccessObject: (req, res, val: { responseTime: number }) =>
      summary(req, res, val.responseTime),
    customErrorObject: (req, res, err, val: { responseTime: number }) => ({
      ...summary(req, res, val.responseTime),
      err,
    }),
  });
}
