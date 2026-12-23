import { Router, type ErrorRequestHandler, type Express } from 'express';
import { ApiError } from '../errors.js';
import { type LtiContext } from './context.js';
import { registerGradeEndpoints } from './ags-endpoints.js';
import { AGAIN, registerLaunchEndpoints } from './launch-endpoints.js';
import { answerOAuthError, answerPage, isBodyFault } from './http.js';
import { registerTokenEndpoint } from './token-endpoint.js';

const BROWSER_PATHS = new Set(['/start', '/auth']);

// A body that cannot be read is the sender's fault, answered in the format it was talking in.
const bodyFaults =
  (ctx: () => LtiContext): ErrorRequestHandler =>
  (err: unknown, req, res, next) => {
    if (!isBodyFault(err)) {
      next(err);
    } else if (req.path === '/token') {
      answerOAuthError(res, 400, 'invalid_request', 'The request body could not be read');
    } else if (BROWSER_PATHS.has(req.path)) {
      answerPage(res, 400, AGAIN, ctx().settings.frameAncestors);
    } else if (err.type === 'entity.too.large') {
      next(new ApiError('payload_too_large', 'The request body is too large'));
    } else if (err.type === 'entity.parse.failed') {
      next(new ApiError('bad_json', 'The request body is not valid JSON'));
    } else {
      next(new ApiError('validation_failed', 'The request could not be read'));
    }
  };

/**
 * LTI 1.3 has its own wire formats (form posts, OAuth, the grade services' media types), so,
 * like SCIM, it is served beside the JSON API: see docs/architecture/lti.md.
 */
export function mountLti(app: Express, ctx: () => LtiContext): void {
  const router = Router();
  router.use((_req, _res, next) => {
    ctx();
    next();
  });
  registerLaunchEndpoints(router, ctx);
  registerTokenEndpoint(router, ctx);
  registerGradeEndpoints(router, ctx);
  router.use(bodyFaults(ctx));
  app.use('/lti', router);
}
