import type { Request, Response } from 'express';
import type { Access } from './access.js';
import type { RouteSpec } from './route.js';

type Answering = 'access' | 'cacheControl' | 'send' | 'status';

/** Sends what the handler returned, the way the route says. */
export async function answer<R>(
  spec: Pick<RouteSpec<Access, unknown, unknown, unknown, R>, Answering>,
  body: R,
  req: Request,
  res: Response,
): Promise<void> {
  // An answer for one person must not be kept by a proxy or a shared browser.
  const cacheControl = spec.cacheControl ?? (spec.access === 'public' ? undefined : 'no-store');
  if (cacheControl) {
    res.set('Cache-Control', cacheControl);
  }
  if (spec.send) {
    await spec.send(body, req, res);
    return;
  }
  const status = typeof spec.status === 'function' ? spec.status(body) : spec.status;
  res.status(status ?? 200).json(body);
}
