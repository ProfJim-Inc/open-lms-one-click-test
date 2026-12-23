import { type Request } from 'express';
import { ApiError } from '../../errors.js';

/** The tags an `If-Match` or `If-None-Match` header names, without quotes. */
const tagsIn = (header: string): string[] =>
  header.split(',').map((tag) => tag.trim().replace(/^(?:W\/)?"(.*)"$/, '$1'));

const names = (header: string, etag: string): boolean =>
  tagsIn(header).some((tag) => tag === '*' || tag === etag);

function fits(req: Request, etag: string | undefined): boolean {
  const match = req.get('if-match');
  const noneMatch = req.get('if-none-match');
  const seen = match === undefined || (etag !== undefined && names(match, etag));
  const absent = noneMatch === undefined || etag === undefined || !names(noneMatch, etag);
  return seen && absent;
}

const says = (req: Request): boolean =>
  req.get('if-match') !== undefined || req.get('if-none-match') !== undefined;

/**
 * Whether a write is about the document as it is now. `strict` is for documents that more than one
 * course writes: one that is there is replaced only by content that says which it has seen.
 */
export function checkPreconditions(req: Request, etag: string | undefined, strict: boolean): void {
  if (!fits(req, etag)) {
    throw new ApiError('precondition_failed', 'The document is not the one you have seen');
  }
  if (strict && req.method === 'PUT' && etag !== undefined && !says(req)) {
    throw new ApiError(
      'conflict',
      'There is a document: read it, then send If-Match with its ETag',
    );
  }
}
