import express, { type Request, type RequestHandler, type Response } from 'express';
import { ApiError } from '../errors.js';

const JSON_TYPES = ['application/json'];
const SCIM_TYPES = [...JSON_TYPES, 'application/scim+json'];
const parserFor = (type: string[]) => express.json({ limit: '1mb', type });
const parseJson = parserFor(JSON_TYPES);
const parseScim = parserFor(SCIM_TYPES);
const parseBytes = express.raw({ limit: '1mb', type: () => true });

// The parser's own messages can quote the body, so each failure gets a fixed reason instead.
function bodyFault(err: unknown): ApiError {
  const { type } = (err ?? {}) as { type?: unknown };
  if (type === 'entity.parse.failed') {
    return new ApiError('bad_json', 'The request body is not valid JSON');
  }
  if (type === 'entity.too.large') {
    return new ApiError('payload_too_large', 'The request body is too large');
  }
  const cause = new Error(
    `the body could not be read: ${typeof type === 'string' ? type : 'unknown'}`,
  );
  return new ApiError('validation_failed', 'The request could not be read', undefined, { cause });
}

// The server itself waits an hour, for uploads. No body read here is large enough to need that.
const BODY_WITHIN = 5 * 60 * 1000;

async function parseWith(
  parse: RequestHandler,
  req: Request,
  res: Response,
  within: number,
): Promise<void> {
  const tooSlow = setTimeout(() => req.destroy(), within);
  await new Promise<void>((resolve, reject) => {
    parse(req, res, (err?: unknown) => {
      if (err === undefined) {
        resolve();
      } else {
        reject(bodyFault(err));
      }
    });
  }).finally(() => clearTimeout(tooSlow));
}

/** A small body as it was sent, whatever it holds. Read after the access check, like the rest. */
export async function readBytes(req: Request, res: Response): Promise<Buffer> {
  await parseWith(parseBytes, req, res, BODY_WITHIN);
  return Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
}

// Run per route, after the access check: nobody without access makes the server read a body.
export async function readBody(
  req: Request,
  res: Response,
  format?: 'scim',
  within = BODY_WITHIN,
): Promise<unknown> {
  const parse = format === 'scim' ? parseScim : parseJson;
  const types = format === 'scim' ? SCIM_TYPES : JSON_TYPES;
  await parseWith(parse, req, res, within);
  const sent = req.get('transfer-encoding') !== undefined || Number(req.get('content-length')) > 0;
  if (sent && req.is(types) === false) {
    throw new ApiError('validation_failed', 'Send the request body as JSON', [
      { path: 'body', message: 'Expected Content-Type: application/json' },
    ]);
  }
  return (req.body as unknown) ?? {};
}

export function checkMediaType(req: Request, expected: string | undefined): void {
  if (expected !== undefined && !req.is(expected)) {
    throw new ApiError('validation_failed', 'The request body is not of the right kind', [
      { path: 'body', message: `Expected Content-Type: ${expected}` },
    ]);
  }
}
