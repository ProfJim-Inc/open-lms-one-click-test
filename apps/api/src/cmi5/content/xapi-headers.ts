import { type ErrorRequestHandler, type RequestHandler } from 'express';
import { ApiError } from '../../errors.js';
import { XAPI_VERSION } from '../records.js';

const VERSION_HEADER = 'X-Experience-API-Version';
/** On what is read of statements: they are all there as soon as they are kept. */
export const CONSISTENT = 'X-Experience-API-Consistent-Through';
const SUPPORTED = /^1\.0(\.\d+)?$/;

/**
 * An AU can be on a site of its own, so any page may ask. What it may do depends on the launch's
 * token alone, which it sends itself: no cookie counts here.
 */
export const fromAnywhere: RequestHandler = (req, res, next) => {
  res.set({
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Expose-Headers': `ETag, Last-Modified, ${VERSION_HEADER}, ${CONSISTENT}`,
  });
  if (req.method !== 'OPTIONS') {
    next();
    return;
  }
  res.set({
    'Access-Control-Allow-Methods': 'GET, HEAD, PUT, POST, DELETE',
    'Access-Control-Allow-Headers': `Authorization, Content-Type, If-Match, If-None-Match, ${VERSION_HEADER}`,
    'Access-Control-Max-Age': '7200',
  });
  res.status(204).end();
};

export const sayVersion: RequestHandler = (_req, res, next) => {
  res.set(VERSION_HEADER, XAPI_VERSION);
  next();
};

export const needVersion: RequestHandler = (req, _res, next) => {
  if (!SUPPORTED.test(req.get(VERSION_HEADER) ?? '')) {
    throw new ApiError('validation_failed', `${VERSION_HEADER} must be 1.0 or 1.0.x`);
  }
  next();
};

// Not plain `Basic`: a browser answers that by asking the learner for a name and a password.
export const nameScheme: ErrorRequestHandler = (err, _req, res, next) => {
  if (err instanceof ApiError && err.status === 401) {
    res.set('WWW-Authenticate', 'xBasic realm="cmi5"');
  }
  next(err);
};
