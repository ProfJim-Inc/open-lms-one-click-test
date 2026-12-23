import express, { type Express, type Request, type RequestHandler } from 'express';
import { type Database, findScormFile } from '@open-lms/db';
import { mountCmi5 } from '../../cmi5/content/routes.js';
import { errorHandler, notFound } from '../../http/error-handler.js';
import { assignRequestId, type Log } from '../../http/request-context.js';
import { type ObjectStore } from '../../storage/object-store.js';
import { atMostAtOnce } from './at-once.js';
import { serveFile } from './files.js';
import { commonHeaders, pagePolicy } from './headers.js';
import { logRequests } from './log-requests.js';
import { type PlayerScript } from './player-script.js';
import { commitSession, openSession } from './session.js';
import { type ContentSettings } from './settings.js';
import { hashOfSent } from './token.js';

export interface ContentAppOptions {
  db: Database;
  store: ObjectStore;
  settings: ContentSettings;
  player: PlayerScript;
  log: Log;
}

// A page that is going away sends each of its last saves without waiting for the one before, and
// its content may commit and finish after that. The last must not be the one that is refused.
const REQUESTS_AT_ONCE = 8;

const page = ({ path }: PlayerScript, { webOrigin }: ContentSettings) => `<!doctype html>
<html lang="en" data-web-origin="${webOrigin}">
  <head>
    <meta charset="utf-8" />
    <title>Course content</title>
    <script type="module" src="${path}"></script>
  </head>
  <body></body>
</html>
`;

const saveLine = (req: Request): string =>
  req.path.endsWith('/commit') ? 'scorm commit' : 'scorm session';

const servePlayer =
  ({ source }: PlayerScript): RequestHandler =>
  (_req, res) => {
    res.set('Cache-Control', 'public, max-age=31536000, immutable');
    res.type('text/javascript').send(source);
  };

/**
 * What the content origin serves: packages' files, the page that runs the SCORM ones, and the
 * endpoints they save through. No route of the API is here, and no request to it carries a sign-in,
 * so the most a package's scripts can reach is what is on their own origin: with a host name for
 * each package, launches of that package alone.
 */
export function createContentApp(options: ContentAppOptions): Express {
  const { db, settings, player, log } = options;
  const app = express();
  app.disable('x-powered-by');
  app.use(assignRequestId, commonHeaders);
  app.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });
  app.get(player.path, servePlayer(player));
  const html = page(player, settings);
  const sessions = { db, settings, log, atOnce: atMostAtOnce(REQUESTS_AT_ONCE) };
  app.get('/s/:token/', (req, res, next) => {
    // Without the slash every relative address on the page would miss the token.
    if (hashOfSent(req.params.token) === undefined || !req.path.endsWith('/')) {
      next();
      return;
    }
    res.set('Content-Security-Policy', pagePolicy(settings)).type('html').send(html);
  });
  const logSaves = logRequests(log, saveLine);
  app.post('/s/:token/session', logSaves, openSession(sessions));
  app.post('/s/:token/commit', logSaves, commitSession(sessions));
  app.get('/s/:token/f/*path', serveFile(options, findScormFile));
  mountCmi5(app, options);
  app.use(notFound);
  app.use(errorHandler(log));
  return app;
}
