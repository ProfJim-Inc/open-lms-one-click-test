import { type Express, type Request, type RequestHandler, Router } from 'express';
import { findCmi5File } from '@open-lms/db';
import { type Log } from '../../http/request-context.js';
import { inTurn } from '../../scorm/content/at-once.js';
import { type FilesOptions, serveFile } from '../../scorm/content/files.js';
import { logRequests } from '../../scorm/content/log-requests.js';
import { XAPI_VERSION } from '../records.js';
import { letIn } from './caller.js';
import { documents } from './documents.js';
import { answerFetch } from './fetch.js';
import { getStatement, postStatements, putStatement } from './statements.js';
import { fromAnywhere, nameScheme, needVersion, sayVersion } from './xapi-headers.js';

// Content sends without waiting for an answer, and each of its requests needs the one before done.
const REQUESTS_IN_LINE = 50;

const xapiLine = ({ method, baseUrl }: Request): string => `${method} ${baseUrl}`;

const RESOURCES = ['/about', '/statements', '/activities/state', '/agents/profile'];

/**
 * The endpoint ends in a slash, as in the cmi5 specification's example. Rustici's cmi5 library puts
 * one more after it, and a course that gets no answer there never starts.
 */
const oneSlash: RequestHandler = (req, _res, next) => {
  req.url = req.url.replace(/^\/{2,}/, '/');
  next();
};

/** The part of an LRS that cmi5 content needs, for what was launched and nothing else. */
function xapiEndpoint(options: FilesOptions & { log: Log }, allow: ReturnType<typeof letIn>) {
  const { db, log } = options;
  const router = Router();
  router.use(oneSlash, fromAnywhere, sayVersion);
  router.use(RESOURCES, logRequests(log, xapiLine));
  router.get('/about', (_req, res) => {
    res.json({ version: [XAPI_VERSION] });
  });
  router.use(RESOURCES, needVersion, allow);
  router
    .route('/statements')
    .get(getStatement(db))
    .post(postStatements(options))
    .put(putStatement(options));
  router.all('/activities/state', documents(options, 'state'));
  router.all('/agents/profile', documents(options, 'agentProfile'));
  router.use(nameScheme);
  return router;
}

/** What the content origin serves for cmi5 courses: their files, their tokens and their records. */
export function mountCmi5(app: Express, options: FilesOptions & { log: Log }): void {
  const { db, log } = options;
  const turns = inTurn(REQUESTS_IN_LINE);
  app.get('/cmi5/play/:token/*path', serveFile(options, findCmi5File));
  app.all(
    '/cmi5/fetch/:key',
    fromAnywhere,
    logRequests(log, () => 'cmi5 fetch'),
    answerFetch(db, turns),
  );
  app.use('/xapi', xapiEndpoint(options, letIn(db, turns)));
}
