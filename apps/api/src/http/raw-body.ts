import { PassThrough, type Readable, type Transform } from 'node:stream';
import { type Request } from 'express';
import { ApiError } from '../errors.js';

/** A body the route reads itself, never held in memory as a whole. */
export interface RawBody {
  /** What `Content-Length` says. Undefined for a body sent without one. */
  length: number | undefined;
  /** Starts reading, through `via` when given. Nothing is read until this is called. */
  open: (via?: Transform) => Readable;
}

const stopped = () =>
  new ApiError('validation_failed', 'The connection closed before the whole body arrived');

// The request itself is never destroyed: that would close the connection before the answer to
// a refused body could be sent. What is left of the body is read and thrown away instead.
function openBody(req: Request, via: Transform): Readable {
  const onClose = () => {
    if (!req.complete) {
      via.destroy(stopped());
    }
  };
  req.once('close', onClose);
  req.once('error', () => via.destroy(stopped()));
  via.once('close', () => {
    req.off('close', onClose);
    req.unpipe(via);
    req.resume();
  });
  // The sender may have left while we were still finding out who it was.
  if (req.destroyed) {
    onClose();
  }
  return req.pipe(via);
}

export function rawBodyOf(req: Request): RawBody {
  const header = req.get('content-length');
  return {
    length: header !== undefined && /^\d{1,15}$/.test(header) ? Number(header) : undefined,
    open: (via = new PassThrough()) => openBody(req, via),
  };
}
