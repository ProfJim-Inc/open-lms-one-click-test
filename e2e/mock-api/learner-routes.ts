// Routes the learner pages call, plus two addresses only tests use: one to make things go
// wrong for a signed-in test, one to read what the mock has stored for it.
import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { disconnect, finishSignIn, listConnections, startSignIn } from './connections.ts';
import {
  confirmCompletion,
  launchCourse,
  listCourses,
  NOT_VALID,
  readCourse,
  readProfile,
  REAL_REPORT_EVERY_SECONDS,
  renewPlayback,
  reportProgress,
  type Answer,
} from './learning.ts';
import { uploadedFile } from './courses.ts';
import { answerMedia } from './media.ts';
import { listPaths, readPath } from './my-paths.ts';
import { readSummary } from './my-summary.ts';
import { withItems, type MockEnrolment } from './courses.ts';
import { launchItem, readOutline } from './outline.ts';
import { readOwnName, saveOwnName } from './own-name.ts';
import { answerPackage } from './package-content.ts';
import { BROKEN_REQUEST_ID, type MockFailure } from './personas.ts';
import { answerUploaded } from './playback.ts';
import {
  callerOf,
  sessionFor,
  stoppedSession,
  tokenOf,
  type CallName,
  type Session,
} from './sessions.ts';

const ID = '([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})';
const ANY = '([^/]+)';

interface Call {
  session: Session;
  /** The id in the address; empty when the address has none or it is not an id. */
  id: string;
  /** The second id, for an address that has two. */
  itemId: string;
  url: URL;
  body: unknown;
}

interface Route {
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  path: RegExp;
  name: CallName;
  run: (call: Call) => Answer;
}

const withId = (run: (call: Call) => Answer) => (call: Call) =>
  new RegExp(`^${ID}$`).test(call.id) ? run(call) : NOT_VALID;

const ROUTES: readonly Route[] = [
  { method: 'GET', path: /^\/me\/name$/, name: 'readName', run: (c) => readOwnName(c.session) },
  {
    method: 'PUT',
    path: /^\/me\/name$/,
    name: 'saveName',
    run: (c) => saveOwnName(c.session, c.body),
  },
  {
    method: 'GET',
    path: /^\/me\/learning-paths$/,
    name: 'paths',
    run: (c) => listPaths(c.session),
  },
  {
    method: 'GET',
    path: new RegExp(`^/me/learning-paths/${ANY}$`),
    name: 'paths',
    run: withId((c) => readPath(c.session, c.id)),
  },
  {
    method: 'GET',
    path: /^\/me\/profile$/,
    name: 'profile',
    run: (c) => readProfile(c.session),
  },
  {
    method: 'GET',
    path: /^\/me\/progress\/summary$/,
    name: 'summary',
    run: (c) => readSummary(c.session),
  },
  {
    method: 'GET',
    path: /^\/me\/courses$/,
    name: 'list',
    run: (c) => listCourses(c.session, c.url),
  },
  {
    method: 'GET',
    path: new RegExp(`^/me/courses/${ANY}$`),
    name: 'read',
    run: withId((c) => readCourse(c.session, c.id)),
  },
  {
    method: 'POST',
    path: new RegExp(`^/me/courses/${ANY}/launch$`),
    name: 'launch',
    run: withId((c) => launchCourse(c.session, c.id)),
  },
  {
    method: 'GET',
    path: new RegExp(`^/me/courses/${ANY}/outline$`),
    name: 'outline',
    run: withId((c) => readOutline(c.session, c.id)),
  },
  {
    method: 'POST',
    path: new RegExp(`^/me/courses/${ANY}/items/${ANY}/launch$`),
    name: 'launch',
    run: withId((c) => launchItem(c.session, c.id, c.itemId)),
  },
  {
    method: 'POST',
    path: new RegExp(`^/me/attempts/${ANY}/progress$`),
    name: 'progress',
    run: withId((c) => reportProgress(c.session, c.id, c.body)),
  },
  {
    method: 'POST',
    path: new RegExp(`^/me/attempts/${ANY}/complete$`),
    name: 'complete',
    run: withId((c) => confirmCompletion(c.session, c.id)),
  },
  {
    method: 'GET',
    path: /^\/me\/connectors$/,
    name: 'connections',
    run: (c) => listConnections(c.session.connection),
  },
  {
    method: 'POST',
    path: /^\/me\/connectors\/finish$/,
    name: 'connections',
    run: (c) => finishSignIn(c.session.connection, c.body),
  },
  {
    method: 'POST',
    path: new RegExp(`^/me/connectors/${ANY}/sign-in$`),
    name: 'connections',
    run: (c) => startSignIn(c.session.connection, c.id),
  },
  {
    method: 'DELETE',
    path: new RegExp(`^/me/connectors/${ANY}$`),
    name: 'connections',
    run: (c) => disconnect(c.session.connection, c.id),
  },
  {
    method: 'POST',
    path: new RegExp(`^/me/attempts/${ANY}/playback$`),
    name: 'playback',
    run: withId((c) => renewPlayback(c.session, c.id, c.body)),
  },
];

function send(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'content-type': 'application/json', 'x-request-id': BROKEN_REQUEST_ID });
  res.end(JSON.stringify(body));
}

function fail(res: ServerResponse, { status, code }: MockFailure): void {
  const message = `mock ${code}: this text must never reach the page`;
  send(res, status, { error: { code, message, requestId: BROKEN_REQUEST_ID } });
}

async function bodyOf(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(chunk as Buffer);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8') || 'null') as unknown;
  } catch {
    return undefined;
  }
}

async function answerRoute(req: IncomingMessage, res: ServerResponse, url: URL, route: Route) {
  const caller = callerOf(tokenOf(req.headers.authorization));
  if ('dropped' in caller) {
    req.socket.destroy();
    return;
  }
  if ('failure' in caller) {
    fail(res, caller.failure);
    return;
  }
  const { session } = caller;
  session.calls[route.name] += 1;
  const [, id = '', itemId = ''] = route.path.exec(url.pathname) ?? [];
  const answer = route.run({ session, id, itemId, url, body: await bodyOf(req) });
  if (answer.ok) {
    send(res, 200, answer.body);
  } else {
    fail(res, answer.failure);
  }
}

interface Control {
  action?: string;
  courseId?: string;
  itemId?: string;
  count?: number;
}

/** The course and, when it is made of modules, everything in it. */
const heldIn = (session: Session, courseId: string | undefined): MockEnrolment[] =>
  withItems(session.enrolments.filter(({ course }) => course.id === courseId));

const CONTROLS: Record<string, (session: Session, control: Control) => void> = {
  expire: (session) => void (session.expired = true),
  restore: (session) => void (session.expired = false),
  deactivate: (session) => void (session.deactivated = true),
  'no-skills': (session) =>
    void (session.profile = { ...session.profile, skills: [], weaknesses: [] }),
  'no-connectors': (session) => void (session.connection.offered = false),
  'fail-profiles': (session, { count }) => void (session.failProfiles = count ?? 1),
  'fail-reports': (session, { count }) => void (session.failReports = count ?? 1),
  'fail-lists': (session, { count }) => void (session.failLists = count ?? 1),
  'fail-outlines': (session, { count }) => void (session.failOutlines = count ?? 1),
  'fail-launches': (session, { count }) => void (session.failLaunches = count ?? 1),
  'lose-answers': (session, { count }) => void (session.loseAnswers = count ?? 1),
  'fail-saves': (session, { count }) => void (session.failSaves = count ?? 1),
  'fail-names': (session, { count }) => void (session.failNames = count ?? 1),
  'short-launches': (session, { count }) => void (session.launchLastsSeconds = count ?? 1),
  'paths-down': (session) => void (session.pathsDown = true),
  'packages-off': (session) => void (session.packagesOff = true),
  // The next launch asks for a report as seldom as the real API does.
  'slow-reports': (session) => void (session.reportEverySeconds = REAL_REPORT_EVERY_SECONDS),
  'slow-answers': (session, { count }) => void (session.answerAfterMs = count ?? 0),
  // Addresses given from now on work this long.
  'short-playback': (session, { count }) => void (session.playbackSeconds = count ?? 1),
  'replace-file': (session, { courseId }) =>
    session.enrolments.forEach(({ course }) => {
      if (course.id === courseId && course.content?.kind === 'video') {
        course.content = { ...course.content, file: uploadedFile(randomUUID()) };
      }
    }),
  unpublish: (session, { courseId }) =>
    heldIn(session, courseId).forEach((held) => void (held.course.published = false)),
  remove: (session, { courseId }) =>
    heldIn(session, courseId).forEach((held) => void (held.removed = true)),
  // An author takes one item out of a course.
  'remove-item': (session, { courseId, itemId }) =>
    heldIn(session, courseId)
      .flatMap(({ modules }) => modules ?? [])
      .forEach((module) => {
        module.items = module.items.filter(({ course }) => course.id !== itemId);
      }),
};

async function answerControl(req: IncomingMessage, res: ServerResponse, url: URL): Promise<void> {
  const session = sessionFor(url.searchParams.get('token') ?? '');
  const control = ((await bodyOf(req)) ?? {}) as Control;
  const change = CONTROLS[control.action ?? ''];
  if (!session || !change) {
    fail(res, { status: 400, code: 'validation_failed' });
    return;
  }
  change(session, control);
  send(res, 200, { ok: true });
}

function answerState(res: ServerResponse, url: URL): void {
  const session = sessionFor(url.searchParams.get('token') ?? '');
  const courseId = url.searchParams.get('courseId');
  // An item is found by its own id.
  const enrolment = withItems(session?.enrolments ?? []).find(
    ({ course }) => course.id === courseId,
  );
  send(res, 200, {
    calls: session?.calls ?? null,
    attempt: enrolment?.attempt ?? null,
    completedAt: enrolment?.completedAt ?? null,
  });
}

// A test turned this session off: "who is this?" must say so too.
function answerStoppedMe(req: IncomingMessage, res: ServerResponse): boolean {
  const failure = stoppedSession(tokenOf(req.headers.authorization));
  if (failure) {
    fail(res, failure);
  }
  return failure !== null;
}

/** Answers a learner route, test address or content address. False when it is none of them. */
export function answerLearner(req: IncomingMessage, res: ServerResponse, url: URL): boolean {
  if (url.pathname === '/me') {
    return answerStoppedMe(req, res);
  }
  if (url.pathname === '/__learning/control') {
    void answerControl(req, res, url);
    return true;
  }
  if (url.pathname === '/__learning/state') {
    answerState(res, url);
    return true;
  }
  const route = ROUTES.find(
    (known) => known.method === req.method && known.path.test(url.pathname),
  );
  if (route) {
    void answerRoute(req, res, url, route);
    return true;
  }
  return (
    answerUploaded(req, res, url) || answerPackage(req, res, url) || answerMedia(req, res, url)
  );
}
