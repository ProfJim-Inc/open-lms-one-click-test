// The package upload routes of the mock API: the same paths, statuses and error codes as the real
// one. It unpacks nothing: it only looks for the name of the file its kind of package has.
import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Cmi5Package, ErrorBody, ErrorCode, ScormPackage } from '@open-lms/contracts';
import { courseNow } from './admin-courses.ts';
import { placeRefusal, putPackage, type Place } from './admin-modules.ts';
import type { Answer } from './answers.ts';
import { permissionsNow, personaFailure, readJson, send, whoCalls } from './people.ts';

const MANIFEST = { scorm: 'imsmanifest.xml', cmi5: 'cmi5.xml' } as const;
type Kind = keyof typeof MANIFEST;

const STATUS = {
  forbidden: 403,
  not_found: 404,
  conflict: 409,
  payload_too_large: 413,
  package_refused: 422,
  content_unavailable: 503,
} as const satisfies Partial<Record<ErrorCode, number>>;
type Refused = keyof typeof STATUS;

/** What a test can make the package routes do for one token (see helpers/packages-api.ts). */
export type PackagesControl =
  /** `sending`: nothing of the file is read. `checking`: all of it is, and the answer waits. */
  | { op: 'hold'; at: 'sending' | 'checking' | null }
  | { op: 'refuse'; code: Refused | null; problems?: string[] }
  | { op: 'warn'; warnings: string[] };

export interface PackageSeen {
  kind: Kind;
  bytes: number;
  type: string | undefined;
}
interface Upload {
  courseId: string;
  kind: Kind;
  /** Left out for the package of a whole course. */
  place: Place | null;
}
interface State {
  hold: Extract<PackagesControl, { op: 'hold' }>['at'];
  refuse: { code: Refused; problems: string[] } | null;
  warnings: string[];
  versions: Map<string, number>;
  seen: PackageSeen[];
  /** Uploads whose sender went away before the answer. */
  cut: number;
}

const CONTROL_PATH = '/__packages/control';
const LOG_PATH = '/__packages/log';
const UPLOAD = /^\/courses\/([^/]+)\/(?:(modules|items)\/([^/]+)\/)?(scorm|cmi5)-package$/;
const TITLE = 'Working at height, the basics';
const LOOK_AGAIN_MS = 50;
const CREATED = 201;
/** The list of names is at the end of a zip. */
const TAIL_BYTES = 64 * 1024;
const states = new Map<string, State>();

function stateFor(token: string): State {
  const known = states.get(token);
  if (known) {
    return known;
  }
  const fresh: State = {
    hold: null,
    refuse: null,
    warnings: [],
    versions: new Map(),
    seen: [],
    cut: 0,
  };
  states.set(token, fresh);
  return fresh;
}

function no(code: Refused, problems: readonly string[] = []): Answer {
  const message = `mock ${code}: this text must never reach the page`;
  const details = problems.map((path) => ({ path, message }));
  const body: ErrorBody = {
    error: { code, message, requestId: 'mock-package', ...(problems.length > 0 && { details }) },
  };
  return { status: STATUS[code], body };
}

/** Waits while a test holds this step. False when the browser gave up meanwhile. */
async function released(req: IncomingMessage, state: State, step: State['hold']): Promise<boolean> {
  while (state.hold === step) {
    if (req.socket.destroyed) {
      return false;
    }
    await new Promise((resolve) => setTimeout(resolve, LOOK_AGAIN_MS));
  }
  return !req.socket.destroyed;
}

async function read(req: IncomingMessage): Promise<{ bytes: number; tail: string }> {
  let bytes = 0;
  let tail = Buffer.alloc(0);
  for await (const chunk of req) {
    bytes += (chunk as Buffer).length;
    tail = Buffer.concat([tail, chunk as Buffer]).subarray(-TAIL_BYTES);
  }
  return { bytes, tail: tail.toString('latin1') };
}

/** `owner`: the course or the item whose package it is. Each counts its own versions. */
function added(
  state: State,
  courseId: string,
  kind: Kind,
  owner = courseId,
): ScormPackage | Cmi5Package {
  const version = (state.versions.get(owner) ?? 0) + 1;
  state.versions.set(owner, version);
  return {
    id: randomUUID(),
    courseId,
    version,
    title: TITLE,
    fileCount: 48,
    totalBytes: 12 * 1024 * 1024,
    warnings: state.warnings,
    createdAt: new Date().toISOString(),
    ...(kind === 'scorm' ? { scormVersion: '2004' as const } : {}),
  };
}

async function take(
  req: IncomingMessage,
  token: string,
  { courseId, kind, place }: Upload,
): Promise<Answer | null> {
  const state = stateFor(token);
  const course = courseNow(token, courseId);
  if (!permissionsNow(token).includes('courses.manage')) {
    return no('forbidden');
  }
  if (!course) {
    return no('not_found');
  }
  const refusal = place && placeRefusal(token, course, place, kind);
  if (refusal) {
    return no(refusal);
  }
  if (!(await released(req, state, 'sending'))) {
    return null;
  }
  const { bytes, tail } = await read(req);
  state.seen.push({ kind, bytes, type: req.headers['content-type'] });
  if (!(await released(req, state, 'checking'))) {
    return null;
  }
  if (state.refuse) {
    return no(state.refuse.code, state.refuse.problems);
  }
  if (!tail.includes(MANIFEST[kind])) {
    return no('package_refused', ['no_manifest']);
  }
  if (place) {
    const put = putPackage(token, course, place, { content: { kind }, title: TITLE });
    return { status: CREATED, body: { ...put, package: added(state, courseId, kind, put.itemId) } };
  }
  course.content = { kind };
  course.updatedAt = new Date().toISOString();
  return { status: CREATED, body: added(state, courseId, kind) };
}

function control(state: State, command: PackagesControl): void {
  if (command.op === 'hold') {
    state.hold = command.at;
  } else if (command.op === 'warn') {
    state.warnings = command.warnings;
  } else {
    const { code, problems = [] } = command;
    state.refuse = code === null ? null : { code, problems };
  }
}

// Not all of `/__packages/`: the lessons themselves live there too (see package-content.ts).
export const isPackagesPath = (pathname: string): boolean =>
  pathname === CONTROL_PATH || pathname === LOG_PATH || UPLOAD.test(pathname);

function uploadOf(pathname: string): Upload {
  const [, courseId = '', where, id = '', kind] = UPLOAD.exec(pathname) ?? [];
  const place = where ? { kind: where as Place['kind'], id } : null;
  return { courseId, kind: kind as Kind, place };
}

/** Answers one package upload, or one of a test's control requests. */
export async function answerPackages(
  req: IncomingMessage,
  res: ServerResponse,
  url: URL,
): Promise<void> {
  const state = stateFor(url.searchParams.get('token') ?? '');
  if (url.pathname === LOG_PATH) {
    send(res, { status: 200, body: { seen: state.seen, cut: state.cut } });
    return;
  }
  if (url.pathname === CONTROL_PATH) {
    control(state, (await readJson(req)) as PackagesControl);
    send(res, { status: 200, body: { status: 'ok' } });
    return;
  }
  const caller = whoCalls(req);
  // A browser that goes away in the middle of a file is a case to serve, not a crash.
  const result =
    'status' in caller
      ? personaFailure(caller)
      : await take(req, caller.token, uploadOf(url.pathname)).catch(() => null);
  if (result === null) {
    stateFor('status' in caller ? '' : caller.token).cut += 1;
    req.socket.destroy();
  } else {
    send(res, result);
  }
}
