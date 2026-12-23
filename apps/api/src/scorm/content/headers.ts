import { type RequestHandler } from 'express';
import { type ContentSettings } from './settings.js';

/** For every answer. The address holds the launch's secret, so it is never sent as a referrer. */
export const commonHeaders: RequestHandler = (_req, res, next) => {
  res.set({
    'Referrer-Policy': 'no-referrer',
    // Chromium turns this event off otherwise, and older courses do their last save in it.
    'Permissions-Policy': 'unload=*',
    'X-Content-Type-Options': 'nosniff',
    'Cross-Origin-Resource-Policy': 'same-origin',
    'Cache-Control': 'no-store',
  });
  next();
};

/** The page around the content: the LMS's own scripts only, inside the LMS's own page only. */
export const pagePolicy = ({ webOrigin }: ContentSettings): string =>
  [
    "default-src 'none'",
    "script-src 'self'",
    "connect-src 'self'",
    "frame-src 'self'",
    "base-uri 'none'",
    "form-action 'none'",
    `frame-ancestors ${webOrigin}`,
  ].join('; ');

/** Content may do what it needs, but only where the player page put it. */
export const filePolicy = ({ webOrigin }: ContentSettings): string =>
  `frame-ancestors 'self' ${webOrigin}`;
