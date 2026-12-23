import { subscribe } from 'node:diagnostics_channel';
import type { IncomingMessage, Server } from 'node:http';

/** The same hour the API gives an upload. */
export const UPLOAD_LIMIT_MS = 60 * 60 * 1000;
/** What Node gives every request by itself. */
const USUAL_LIMIT_MS = 5 * 60 * 1000;

const UPLOADS =
  /^\/admin-api\/(?:courses\/[^/]+\/package|video-uploads\/[^/]+\/parts)\/[^/?]+(?:\?|$)/;

/** Ends a request whose body has not come in time, as Node itself would have. */
function limitBody(request: IncomingMessage, limitMs: number): void {
  const { headers } = request;
  if (headers['content-length'] === undefined && headers['transfer-encoding'] === undefined) {
    return;
  }
  const timer = setTimeout(() => {
    if (!request.complete) {
      request.destroy();
    }
  }, limitMs);
  timer.unref();
  request.once('close', () => clearTimeout(timer));
}

/**
 * Node ends a request that has not fully arrived within five minutes, which a large file over
 * a slow line has not. Next makes the server itself and has no setting for this, so the limit is
 * put on it as its first request comes in; Node reads it anew each time it checks. Node has one
 * limit per server, so every other request gets its five minutes back here.
 */
export function allowLongUploads(usualLimitMs = USUAL_LIMIT_MS): void {
  subscribe('http.server.request.start', (message) => {
    const { request, server } = message as { request: IncomingMessage; server: Server };
    server.requestTimeout = UPLOAD_LIMIT_MS;
    if (!UPLOADS.test(request.url ?? '')) {
      limitBody(request, usualLimitMs);
    }
  });
}
