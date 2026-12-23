// The learning path routes of the mock API: the same paths, statuses and error codes as the real
// one (apps/api/src/routes/learning-paths.ts). How far people are is made up, but always the same.
import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type {
  Assignment,
  AssignmentTarget,
  DueDate,
  LearningPath,
  PathCourse,
  PathLearner,
  PathSummary,
  Permission,
} from '@open-lms/contracts';
import { courseNow, pageOf } from './admin-courses.ts';
import { failure, type Answer, type SentCode } from './answers.ts';
import { covered, named } from './enrolment-rules.ts';
import { emailToShow, type Named } from './courses-data.ts';
import { daysFromNow, seedAssignments, seedPaths, type StoredPath } from './learning-paths-data.ts';
import {
  peopleNow,
  permissionsNow,
  personaFailure,
  readJson,
  send,
  tokenOf,
  whoCalls,
} from './people.ts';
import { UNREACHABLE } from './personas.ts';

/** What a test can make the path routes do for one token. */
export interface PathsControl {
  op: 'fail';
  mode: 'down' | 'broken' | 'forbidden' | null;
}

interface State {
  paths: StoredPath[];
  assignments: Assignment[];
  failure: PathsControl['mode'];
}
interface Body {
  title?: string;
  description?: string;
  courseIds?: string[];
  target?: AssignmentTarget;
  due?: DueDate;
}
interface Call {
  token: string;
  state: State;
  query: URLSearchParams;
  body: Body;
}
interface Route {
  method: string;
  pattern: RegExp;
  access: Permission;
  run: (call: Call, parts: string[]) => Answer;
}

const CONTROL_PATH = '/__paths/control';
const CREATED = 201;
const NO_CONTENT = 204;
const DAY_MS = 86_400_000;
const states = new Map<string, State>();

function stateFor(token: string): State {
  const known = states.get(token);
  const state = known ?? { paths: seedPaths(), assignments: seedAssignments(), failure: null };
  states.set(token, state);
  return state;
}

const ok = (body: unknown, status = 200): Answer => ({ status, body });

const coursesOf = ({ token }: Call, { courseIds }: StoredPath): PathCourse[] =>
  courseIds.flatMap((id) => {
    const course = courseNow(token, id);
    return course ? [{ id, title: course.title, published: course.published }] : [];
  });

function summaryOf(call: Call, path: StoredPath): PathSummary {
  const { courseIds: _courseIds, ...rest } = path;
  return { ...rest, courseCount: coursesOf(call, path).length };
}

const whole = (call: Call, path: StoredPath): LearningPath => ({
  ...summaryOf(call, path),
  courses: coursesOf(call, path),
});

const byTitle = (one: { title: string }, other: { title: string }): number =>
  one.title.localeCompare(other.title);

function listed({ state, query }: Call): StoredPath[] {
  const search = query.get('search')?.toLowerCase() ?? '';
  return state.paths.filter(({ title }) => title.toLowerCase().includes(search)).sort(byTitle);
}

function withPath(call: Call, id: string | undefined, run: (path: StoredPath) => Answer): Answer {
  const path = call.state.paths.find((candidate) => candidate.id === id);
  return path ? run(path) : failure('not_found');
}

const givenTo = ({ state }: Call, pathId: string): Assignment[] =>
  state.assignments.filter((assignment) => assignment.pathId === pathId);

function create(call: Call): Answer {
  const now = new Date().toISOString();
  const { title = '', description } = call.body;
  const path: StoredPath = {
    id: randomUUID(),
    title: title.trim(),
    description: description?.trim() || null,
    courseIds: [],
    createdAt: now,
    updatedAt: now,
  };
  call.state.paths.push(path);
  return ok(whole(call, path), CREATED);
}

function change(call: Call, path: StoredPath): Answer {
  const { title = path.title, description } = call.body;
  Object.assign(path, {
    title,
    description: description === undefined ? path.description : description.trim() || null,
    updatedAt: new Date().toISOString(),
  });
  return ok(whole(call, path));
}

function remove(call: Call, path: StoredPath): Answer {
  if (givenTo(call, path.id).length > 0) {
    return failure('conflict');
  }
  call.state.paths = call.state.paths.filter((other) => other !== path);
  return { status: NO_CONTENT, body: null };
}

function setCourses(call: Call, path: StoredPath): Answer {
  const { token, body } = call;
  const next = body.courseIds ?? [];
  if (givenTo(call, path.id).length > 0 && !permissionsNow(token).includes('enrolments.manage')) {
    return failure('forbidden');
  }
  if (next.some((id) => !courseNow(token, id))) {
    return failure('not_found');
  }
  Object.assign(path, { courseIds: next, updatedAt: new Date().toISOString() });
  return ok(whole(call, path));
}

const isPast = (due: DueDate | undefined): boolean =>
  due?.kind === 'fixed' && Date.parse(due.at) <= Date.now();
const PAST = failure('validation_failed', [{ path: 'body.due.at', message: 'mock: in the past' }]);

/** The target with its name; null when there is none; false for someone who is deactivated. */
function targetOf(call: Call, target: AssignmentTarget): Assignment['target'] | null | false {
  if (target.kind !== 'person') {
    return named(call, target);
  }
  const person = peopleNow(call.token).find(({ id }) => id === target.userId);
  if (!person) {
    return null;
  }
  return person.status !== 'deactivated' && { ...target, name: person.displayName ?? person.email };
}

const withoutName = ({ target }: Pick<Assignment, 'target'>): string =>
  JSON.stringify({ ...target, name: undefined });

function assign(call: Call, path: StoredPath): Answer {
  const { target: asked, due } = call.body;
  if (!asked || !due) {
    return failure('validation_failed', [{ path: 'body', message: 'mock: bad assignment' }]);
  }
  if (isPast(due)) {
    return PAST;
  }
  const target = targetOf(call, asked);
  if (!target) {
    return failure(target === null ? 'not_found' : 'conflict');
  }
  const same = givenTo(call, path.id).find(
    (known) => withoutName(known) === withoutName({ target }),
  );
  if (same) {
    return JSON.stringify(same.due) === JSON.stringify(due)
      ? ok({ ...same, created: false })
      : failure('conflict');
  }
  const createdAt = new Date().toISOString();
  const made: Assignment = { id: randomUUID(), pathId: path.id, target, due, createdAt };
  call.state.assignments.push(made);
  return ok({ ...made, created: true }, CREATED);
}

function withAssignment(
  call: Call,
  [pathId, id]: string[],
  run: (assignment: Assignment) => Answer,
): Answer {
  const found = call.state.assignments.find((one) => one.id === id && one.pathId === pathId);
  return found ? run(found) : failure('not_found');
}

function moveDue({ body }: Call, assignment: Assignment): Answer {
  if (!body.due || isPast(body.due)) {
    return PAST;
  }
  return ok(Object.assign(assignment, { due: body.due }));
}

function dueFor({ due, createdAt }: Assignment): string | null {
  if (due.kind === 'fixed') {
    return due.at;
  }
  return due.kind === 'none'
    ? null
    : new Date(Date.parse(createdAt) + due.days * DAY_MS).toISOString();
}

/** The people one assignment reaches, by the same rules as for a course. */
const reached = (token: string, { target }: Assignment): Named[] =>
  target.kind === 'person'
    ? peopleNow(token).filter(({ id }) => id === target.userId)
    : covered(token, target);

/** Everyone on the path. Each has done one course more than the person before, then from none. */
function learnersOf(call: Call, path: StoredPath): PathLearner[] {
  const total = coursesOf(call, path).filter((course) => course.published).length;
  const people = new Map<string, { person: Named; at: string; due: string | null }>();
  for (const assignment of givenTo(call, path.id)) {
    const due = dueFor(assignment);
    for (const person of reached(call.token, assignment)) {
      const known = people.get(person.id);
      const first = [known?.due, due].filter((at) => typeof at === 'string').sort()[0] ?? null;
      people.set(person.id, { person, at: known?.at ?? assignment.createdAt, due: first });
    }
  }
  return [...people].map(([userId, { person, at, due }], index) => {
    const done = total === 0 ? 0 : (index + 1) % (total + 1);
    const isDone = total > 0 && done === total;
    return {
      userId,
      displayName: person.displayName,
      email: emailToShow(person),
      assignedAt: at,
      dueAt: due,
      overdue: due !== null && Date.parse(due) < Date.now() && !isDone && total > 0,
      completedCourses: done,
      totalCourses: total,
      completedAt: isDone ? daysFromNow(-2) : null,
    };
  });
}

function report(call: Call, path: StoredPath): Answer {
  const learners = learnersOf(call, path);
  return ok({
    id: path.id,
    title: path.title,
    learners: learners.length,
    completed: learners.filter(({ completedAt }) => completedAt !== null).length,
    overdue: learners.filter(({ overdue }) => overdue).length,
  });
}

function learners(call: Call, path: StoredPath): Answer {
  const all = learnersOf(call, path);
  const late = all
    .filter(({ overdue }) => overdue)
    .sort((one, other) => (one.dueAt ?? '').localeCompare(other.dueAt ?? ''));
  return pageOf(call.query.get('status') === 'overdue' ? late : all, call.query);
}

const at = (path: string): RegExp => new RegExp(`^${path}$`);
const ONE = String.raw`\/learning-paths\/([^/]+)`;
const GIVEN = String.raw`${ONE}\/assignments`;
const REPORTS = String.raw`\/progress\/learning-paths`;
const MANAGE: Permission = 'courses.manage';
const ENROL: Permission = 'enrolments.manage';
const REPORT: Permission = 'progress.read';

type OnPath = (call: Call, path: StoredPath) => Answer;
const onPath = (method: string, path: string, access: Permission, run: OnPath): Route => ({
  method,
  pattern: at(path),
  access,
  run: (call, [id]) => withPath(call, id, (found) => run(call, found)),
});

const ROUTES: readonly Route[] = [
  {
    method: 'GET',
    pattern: at('/learning-paths'),
    access: MANAGE,
    run: (call) =>
      pageOf(
        listed(call).map((path) => summaryOf(call, path)),
        call.query,
      ),
  },
  { method: 'POST', pattern: at('/learning-paths'), access: MANAGE, run: create },
  onPath('GET', ONE, MANAGE, (call, path) => ok(whole(call, path))),
  onPath('PATCH', ONE, MANAGE, change),
  onPath('DELETE', ONE, MANAGE, remove),
  onPath('PUT', `${ONE}\\/courses`, MANAGE, setCourses),
  onPath('GET', GIVEN, ENROL, (call, path) => pageOf(givenTo(call, path.id).reverse(), call.query)),
  onPath('POST', GIVEN, ENROL, assign),
  {
    method: 'PATCH',
    pattern: at(`${GIVEN}\\/([^/]+)`),
    access: ENROL,
    run: (call, parts) => withAssignment(call, parts, (found) => moveDue(call, found)),
  },
  {
    method: 'DELETE',
    pattern: at(`${GIVEN}\\/([^/]+)`),
    access: ENROL,
    run: (call, parts) =>
      withAssignment(call, parts, (found) => {
        call.state.assignments.splice(call.state.assignments.indexOf(found), 1);
        return { status: NO_CONTENT, body: null };
      }),
  },
  {
    method: 'GET',
    pattern: at(REPORTS),
    access: REPORT,
    run: (call) =>
      pageOf(
        listed(call)
          .filter((path) => learnersOf(call, path).length > 0)
          .map(({ id, title }) => ({ id, title })),
        call.query,
      ),
  },
  onPath('GET', `${REPORTS}\\/([^/]+)`, REPORT, report),
  onPath('GET', `${REPORTS}\\/([^/]+)\\/learners`, REPORT, learners),
];

const FAILED: Record<'broken' | 'forbidden', SentCode> = {
  broken: 'internal',
  forbidden: 'forbidden',
};

async function answer(req: IncomingMessage, url: URL): Promise<Answer | null> {
  const caller = whoCalls(req);
  if ('status' in caller) {
    return personaFailure(caller);
  }
  const { token } = caller;
  const state = stateFor(token);
  if (state.failure !== null) {
    return state.failure === 'down' ? null : failure(FAILED[state.failure]);
  }
  for (const route of ROUTES) {
    const parts = route.method === req.method ? route.pattern.exec(url.pathname) : null;
    if (parts) {
      if (!permissionsNow(token).includes(route.access)) {
        return failure('forbidden');
      }
      const body = ((await readJson(req)) ?? {}) as Body;
      return route.run({ token, state, query: url.searchParams, body }, parts.slice(1));
    }
  }
  return failure('not_found');
}

async function answerControl(req: IncomingMessage, url: URL): Promise<Answer> {
  const { mode } = (await readJson(req)) as PathsControl;
  stateFor(url.searchParams.get('token') ?? '').failure = mode;
  return ok({ status: 'ok' });
}

export const isPathsPath = (pathname: string): boolean =>
  /^\/(__paths|learning-paths|progress\/learning-paths)(\/|$)/.test(pathname);

/** Answers one learning path request, or a test's control request. */
export async function answerPaths(
  req: IncomingMessage,
  res: ServerResponse,
  url: URL,
): Promise<void> {
  const isControl = url.pathname === CONTROL_PATH;
  const result = isControl ? await answerControl(req, url) : await answer(req, url);
  if (result === null || tokenOf(req).startsWith(UNREACHABLE)) {
    req.socket.destroy();
  } else {
    send(res, result);
  }
}
