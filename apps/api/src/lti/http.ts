import { createHash, randomBytes } from 'node:crypto';
import express, { type Request, type RequestHandler, type Response } from 'express';

/** The stored form of a secret: only its SHA-256 is kept, so a database copy opens nothing. */
export const hashOf = (secret: string): string => createHash('sha256').update(secret).digest('hex');
export const newSecret = (): string => randomBytes(32).toString('base64url');

/** Form bodies of the LTI messages: small, flat and never JSON. */
export const readForm: RequestHandler = express.urlencoded({
  extended: false,
  limit: '16kb',
  parameterLimit: 20,
});

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The request's parameters: the query of a GET, the form of a POST. */
export const paramsOf = (req: Request): Record<string, unknown> =>
  req.method === 'POST' ? ((req.body as Record<string, unknown> | undefined) ?? {}) : req.query;

const escapeHtml = (text: string): string =>
  text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * A plain page for the learner's browser when a launch cannot go on. It says what to do, never
 * why in detail: the details are in the log, and the page may be shown inside the LMS's frame.
 */
export function answerPage(
  res: Response,
  status: number,
  message: string,
  frameAncestors: readonly string[],
): void {
  const ancestors = frameAncestors.length > 0 ? frameAncestors.join(' ') : "'none'";
  res
    .status(status)
    .set('Content-Security-Policy', `default-src 'none'; frame-ancestors ${ancestors}`)
    .set('Cache-Control', 'no-store')
    .type('html')
    .send(
      `<!doctype html><html lang="en"><meta charset="utf-8"><title>Launch</title>` +
        `<p>${escapeHtml(message)}</p></html>`,
    );
}

/** An OAuth 2.0 error answer (RFC 6749 5.2), never cached. */
export function answerOAuthError(
  res: Response,
  status: number,
  error: string,
  description: string,
): void {
  if (status === 401) {
    res.set('WWW-Authenticate', 'Bearer');
  }
  res
    .status(status)
    .set('Cache-Control', 'no-store')
    .json({ error, error_description: description });
}

/** The token of an `Authorization: Bearer` header, or undefined. */
export function bearerOf(req: Request): string | undefined {
  const match = /^Bearer ([A-Za-z0-9._~+/-]+=*)$/.exec(req.get('Authorization') ?? '');
  return match?.[1];
}

// One cookie per launch, so a second launch in another tab does not undo the first.
const bindCookieName = (launchId: string): string => `lti_bind_${launchId}`;

/** Where the LTI endpoints are, as the browser sees them: under the public URL's path. */
export const bindCookiePath = (publicUrl: string): string =>
  `${new URL(publicUrl).pathname.replace(/\/$/, '')}/lti`;

export interface BindCookie {
  launchId: string;
  value: string;
  maxAgeSeconds: number;
  path: string;
}

/**
 * Ties the tool's sign-in request to the browser that started the launch. Partitioned and
 * SameSite=None, so it is sent when the tool posts back inside the LMS's frame, and only there.
 */
export function setBindCookie(res: Response, cookie: BindCookie): void {
  const { launchId, value, maxAgeSeconds, path } = cookie;
  res.append(
    'Set-Cookie',
    `${bindCookieName(launchId)}=${value}; Path=${path}; Max-Age=${maxAgeSeconds}; HttpOnly; Secure; SameSite=None; Partitioned`,
  );
}

export function bindCookieOf(req: Request, launchId: string): string | undefined {
  for (const part of (req.get('Cookie') ?? '').split(';')) {
    const [name, ...value] = part.trim().split('=');
    if (name === bindCookieName(launchId) && value.length > 0) {
      return value.join('=');
    }
  }
  return undefined;
}

/** Body parser failures, which carry a client status and a fixed type, not the body. */
export function isBodyFault(err: unknown): err is { status: number; type: string } {
  const { status, type } = (err ?? {}) as { status?: unknown; type?: unknown };
  return typeof type === 'string' && typeof status === 'number' && status >= 400 && status < 500;
}
