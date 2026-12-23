// A stand-in for the LMS API, so the web app's server-side calls have something to ask.
// Run by Playwright (see playwright.config.ts). Node runs this TypeScript file as it is.
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import process from 'node:process';
import { answerCourses, isCoursesPath } from './admin-courses.ts';
import { answerAiProvider, isAiProviderPath } from './ai-provider.ts';
import { answerAudit, isAuditPath } from './audit.ts';
import { answerAiCoach, isAiCoachPath } from './ai-coach.ts';
import { answerBrand, isBrandPath } from './brand.ts';
import { allowed, SIGN_IN_PATH } from './connections.ts';
import { answerConnectorApps, isConnectorAppsPath } from './connector-apps.ts';
import { answerContextPolicy, isContextPolicyPath } from './context-policy.ts';
import { answerInviteLink, isInviteLinkPath } from './invite-password.ts';
import { answerLibrary, isLibraryPath } from './library.ts';
import { answerLtiTools, isLtiToolsPath } from './lti-tools.ts';
import { answerMcp } from './mcp.ts';
import { answerLearner } from './learner-routes.ts';
import { answerPaths, isPathsPath } from './learning-paths.ts';
import { answerOrgTree, isOrgTreePath } from './org-tree.ts';
import { answerOverview } from './overview.ts';
import { answerPackages, isPackagesPath } from './package-uploads.ts';
import { answerPeople, isPeoplePath, meNow, peopleNow } from './people.ts';
import { answerSummary, answerUnitProgress } from './progress-summary.ts';
import { sessionFor, tokenOf } from './sessions.ts';
import { answerSignIn, isSignInPath } from './sign-in.ts';
import {
  BROKEN_REQUEST_ID,
  FAILURES,
  MOCK_API_PORT,
  PEOPLE,
  UNREACHABLE,
  type MockFailure,
} from './personas.ts';
import { answerSetup } from './setup.ts';
import { SIGN_IN_PAGE, SIGN_IN_PAGE_PATH } from './sign-in-page.ts';
import { answerUploads, isUploadsPath } from './video-uploads.ts';

const UNAUTHENTICATED: MockFailure = { status: 401, code: 'unauthenticated' };
const BEARER = /^Bearer (.+)$/;
// A test may add `~<anything>` to a key to get a counter of its own.
const NONCE = /~.*$/;
type Handler = (req: IncomingMessage, res: ServerResponse, url: URL) => unknown;
// Routes that live at one exact address.
const FIXED_ROUTES = new Map<string, Handler>([
  ['/admin/mcp', answerMcp],
  ['/me/mcp-connection', answerMcp],
  ['/admin/overview', answerOverview],
  ['/admin/setup', answerSetup],
  ['/progress/summary', answerSummary],
  ['/progress/units', answerUnitProgress],
]);
const calls = new Map<string, number>();

function send(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'content-type': 'application/json', 'x-request-id': BROKEN_REQUEST_ID });
  res.end(JSON.stringify(body));
}

function fail(res: ServerResponse, { status, code }: MockFailure): void {
  const message = `mock ${code}: this text must never reach the page`;
  send(res, status, { error: { code, message, requestId: BROKEN_REQUEST_ID } });
}

function answerMe(req: IncomingMessage, res: ServerResponse): void {
  const token = BEARER.exec(req.headers.authorization ?? '')?.[1] ?? '';
  calls.set(token, (calls.get(token) ?? 0) + 1);
  const key = token.replace(NONCE, '');
  if (key === UNREACHABLE) {
    req.socket.destroy();
  } else if (Object.hasOwn(PEOPLE, key)) {
    const persona = PEOPLE[key as keyof typeof PEOPLE];
    const displayName = sessionFor(token)?.displayName ?? persona.displayName;
    send(res, 200, { ...meNow(token, persona), displayName });
  } else if (Object.hasOwn(FAILURES, key)) {
    fail(res, FAILURES[key as keyof typeof FAILURES]);
  } else {
    fail(res, UNAUTHENTICATED);
  }
}

function answerRest(req: IncomingMessage, res: ServerResponse, url: URL): void {
  if (url.pathname === '/me') {
    answerMe(req, res);
  } else if (url.pathname === SIGN_IN_PATH) {
    res.writeHead(302, { location: allowed(url) }).end();
  } else if (url.pathname === SIGN_IN_PAGE_PATH) {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(SIGN_IN_PAGE);
  } else if (url.pathname === '/__calls') {
    send(res, 200, { me: calls.get(url.searchParams.get('token') ?? '') ?? 0 });
  } else if (url.pathname === '/__health') {
    send(res, 200, { status: 'ok' });
  } else {
    fail(res, { status: 404, code: 'not_found' });
  }
}

interface Area {
  holds: (path: string) => boolean;
  answer: (req: IncomingMessage, res: ServerResponse, url: URL) => unknown;
}

/** The first one that holds the path answers. */
const AREAS: readonly Area[] = [
  { holds: isPeoplePath, answer: answerPeople },
  { holds: isAiCoachPath, answer: answerAiCoach },
  { holds: isBrandPath, answer: answerBrand },
  { holds: isUploadsPath, answer: answerUploads },
  { holds: isPackagesPath, answer: answerPackages },
  { holds: isAuditPath, answer: answerAudit },
  // Before the courses: the reports of the paths sit under theirs.
  { holds: isPathsPath, answer: answerPaths },
  { holds: isCoursesPath, answer: answerCourses },
  { holds: isAiProviderPath, answer: answerAiProvider },
  { holds: isConnectorAppsPath, answer: answerConnectorApps },
  { holds: isContextPolicyPath, answer: answerContextPolicy },
  { holds: isLibraryPath, answer: answerLibrary },
  {
    holds: isOrgTreePath,
    answer: (req, res, url) => answerOrgTree(req, res, url, peopleNow),
  },
  { holds: isSignInPath, answer: answerSignIn },
  { holds: isLtiToolsPath, answer: answerLtiTools },
];

const urlOf = (req: IncomingMessage): URL => new URL(req.url ?? '/', 'http://mock');

/** Zero unless a test asked for slow answers, so that a page is seen while it loads. */
function delayOf(req: IncomingMessage, url: URL): number {
  const token = tokenOf(req.headers.authorization);
  return url.pathname.startsWith('/me/') ? (sessionFor(token)?.answerAfterMs ?? 0) : 0;
}

function answer(req: IncomingMessage, res: ServerResponse, url: URL): void {
  const fixed = FIXED_ROUTES.get(url.pathname);
  const area = AREAS.find(({ holds }) => holds(url.pathname));
  if (fixed) {
    void fixed(req, res, url);
  } else if (isInviteLinkPath(url.pathname)) {
    void answerInviteLink(req, url.pathname).then(({ status, body }) => send(res, status, body));
  } else if (area) {
    void area.answer(req, res, url);
  } else if (!answerLearner(req, res, url)) {
    answerRest(req, res, url);
  }
}

const server = createServer((req, res) => {
  const url = urlOf(req);
  const delay = delayOf(req, url);
  if (delay > 0) {
    setTimeout(() => answer(req, res, url), delay);
  } else {
    answer(req, res, url);
  }
});

server.listen(MOCK_API_PORT, () =>
  process.stdout.write(`mock api listening on :${MOCK_API_PORT}\n`),
);
