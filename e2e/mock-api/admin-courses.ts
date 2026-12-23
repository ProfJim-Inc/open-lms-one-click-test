// The course, enrolment and progress routes of the mock API: the same paths, statuses and error
// codes as the real one. Each access token has its own copy, so tests do not see each other.
import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type {
  Course,
  Enrolment,
  EnrolmentRule,
  Permission,
  Person,
  ReportCourse,
} from '@open-lms/contracts';
import {
  addModuleBehind,
  canOpen,
  counted,
  readModules,
  saveModules,
  stored,
} from './admin-modules.ts';
import { failure, type Answer, type SentCode } from './answers.ts';
import {
  COURSES,
  completedEarlier,
  confirmed,
  CROWD,
  enrolled,
  fileCourses,
  notOpened,
  opened,
  seedCourses,
  SMALL_CLASSES,
  watched,
  type Enrolled,
} from './courses-data.ts';
import { hasUnitNow } from './org-tree.ts';
import { createRule, deleteRule, dryRun, isCovered, type RuleBook } from './enrolment-rules.ts';
import { countUses } from './org-tree.ts';
import { FIXTURES } from './people-data.ts';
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

/** What a test can make the course routes do for one token (see helpers/courses-api.ts). */
export type CoursesControl =
  | { op: 'fail'; mode: 'down' | 'broken' | 'forbidden' | null }
  | { op: 'delete'; id: string }
  /** Someone else adds a module to a course. */
  | { op: 'add_module'; id: string; title: string }
  | { op: 'file' };

interface State {
  courses: Course[];
  enrolments: Enrolled[];
  rules: EnrolmentRule[];
  /** See RuleBook. */
  byRule: Set<string>;
  failure: Extract<CoursesControl, { op: 'fail' }>['mode'];
  /** Every request served, as "METHOD path?query". */
  log: string[];
}
interface Call {
  token: string;
  state: State;
  query: URLSearchParams;
  body: Partial<Course>;
}
interface Route {
  method: string;
  pattern: RegExp;
  access: Permission;
  run: (call: Call, parts: string[]) => Answer;
}

const CONTROL_PATH = '/__courses/control';
const LOG_PATH = '/__courses/log';
const CREATED = 201;
const DEFAULT_LIMIT = 25;
const GRACE = { id: FIXTURES.plain, displayName: 'Grace Mbeki', email: 'grace.mbeki@example.org' };
const STAGES = [notOpened, opened, confirmed, completedEarlier];
const states = new Map<string, State>();

const idOf = (prefix: string, index: number): string =>
  `${prefix}-4444-4444-8444-${String(index).padStart(12, '0')}`;

function smallClasses(crowd: readonly Person[]): Enrolled[] {
  return seedCourses().flatMap((course, place) => {
    const [size, done] = SMALL_CLASSES[course.title] ?? [0, 0];
    return crowd.slice(0, size).map((person, index) => {
      const id = idOf('44444446', place * CROWD + index);
      const row = enrolled(course.id, person, id);
      return index < done ? confirmed(row) : row;
    });
  });
}

/** Grace is part way through a video and opened a link; the crowded course has more than one page. */
function seedEnrolments(token: string): Enrolled[] {
  const crowd = peopleNow(token).slice(-CROWD);
  return [
    watched(enrolled(COURSES.watched, GRACE, idOf('44444444', 1)), 0.34),
    opened(enrolled(COURSES.link, GRACE, idOf('44444444', 0))),
    ...crowd.map((person, index) => {
      const row = enrolled(COURSES.crowded, person, idOf('44444445', index));
      return STAGES[index % STAGES.length]?.(row) ?? row;
    }),
    ...smallClasses(crowd),
  ];
}

function stateFor(token: string): State {
  const known = states.get(token);
  if (known) {
    return known;
  }
  const fresh: State = {
    courses: seedCourses(),
    enrolments: seedEnrolments(token),
    rules: [],
    byRule: new Set(),
    failure: null,
    log: [],
  };
  states.set(token, fresh);
  return fresh;
}

countUses('rules', (token, unitId) => {
  const targets = stateFor(token).rules.map(({ target }) => target);
  return targets.filter((target) => target.kind === 'unit' && target.orgUnitId === unitId).length;
});

const ok = (body: unknown, status = 200): Answer => ({ status, body });

/** One page. The cursor is the place to start from, written so a page cannot read meaning in it. */
export function pageOf<Item>(items: readonly Item[], query: URLSearchParams): Answer {
  const limit = Number(query.get('limit') ?? DEFAULT_LIMIT);
  const cursor = query.get('cursor');
  const start = cursor === null ? 0 : Number(Buffer.from(cursor, 'base64url').toString('utf8'));
  if (!Number.isInteger(start)) {
    return failure('validation_failed', [{ path: 'query.cursor', message: 'mock: bad cursor' }]);
  }
  const end = start + limit;
  const nextCursor = end < items.length ? Buffer.from(String(end)).toString('base64url') : null;
  return ok({ items: items.slice(start, end), nextCursor });
}

function found({ state, query }: Call): Course[] {
  const search = query.get('search')?.toLowerCase() ?? '';
  const published = query.get('published');
  const kind = query.get('kind');
  const category = query.get('category')?.toLowerCase() ?? null;
  return state.courses
    .filter(
      (course) =>
        course.title.toLowerCase().includes(search) &&
        (published === null || String(course.published) === published) &&
        (kind === null || course.content?.kind === kind) &&
        (category === null || (course.category ?? '').toLowerCase() === category),
    )
    .sort((one, other) => one.title.localeCompare(other.title));
}

function withCourse(call: Call, id: string | undefined, run: (course: Course) => Answer): Answer {
  const course = call.state.courses.find((candidate) => candidate.id === id);
  return course ? run(course) : failure('not_found');
}

/** The course as it is stored now, for the upload routes that change it. */
export const courseNow = (token: string, id: string): Course | undefined =>
  stateFor(token).courses.find((course) => course.id === id);

const isStarted = ({ state }: Call, { id }: Course): boolean =>
  state.enrolments.some((row) => row.courseId === id && row.attempt !== null);

function change(call: Call, course: Course): Answer {
  const { body } = call;
  const content =
    body.content === undefined ? course.content : stored(body.content, course.content);
  const next = { ...course, ...body, content, updatedAt: new Date().toISOString() };
  const kindFixed = isStarted(call, course) && next.content?.kind !== course.content?.kind;
  if (kindFixed || (course.published && !canOpen(call.token, next))) {
    return failure('conflict');
  }
  return ok(counted(call.token, Object.assign(course, next)));
}

function setPublished({ token }: Call, course: Course, published: boolean): Answer {
  return published && !canOpen(token, course)
    ? failure('conflict')
    : ok(counted(token, Object.assign(course, { published })));
}

const bookOf = ({ token, state }: Call): RuleBook => ({ token, ...state });

const enrolmentOf = ({
  enrolmentId,
  attempt: _attempt,
  scores: _scores,
  displayName: _name,
  email: _email,
  ...row
}: Enrolled) => ({ id: enrolmentId, byHand: true, ...row }) satisfies Enrolment;

function enrol(call: Call, course: Course, userId: string | undefined): Answer {
  const person = peopleNow(call.token).find((candidate) => candidate.id === userId);
  if (!person) {
    return failure('not_found');
  }
  if (person.status === 'deactivated') {
    return failure('conflict');
  }
  const known = call.state.enrolments.find(
    (row) => row.courseId === course.id && row.userId === person.id,
  );
  if (known) {
    known.removedAt = null;
    call.state.byRule.delete(known.enrolmentId);
    return ok(enrolmentOf(known));
  }
  const row = enrolled(course.id, person, randomUUID());
  call.state.enrolments.push(row);
  return ok(enrolmentOf(row));
}

function remove(call: Call, course: Course, userId: string | undefined): Answer {
  const row = call.state.enrolments.find(
    (candidate) => candidate.courseId === course.id && candidate.userId === userId,
  );
  if (!row) {
    return failure('not_found');
  }
  if (!isCovered(bookOf(call), course.id, row.userId)) {
    row.removedAt ??= new Date().toISOString();
  }
  return ok(enrolmentOf(row));
}

function create({ state, body }: Call): Answer {
  const now = new Date().toISOString();
  const course: Course = {
    id: randomUUID(),
    title: body.title ?? '',
    description: body.description ?? null,
    category: body.category ?? null,
    published: false,
    content: stored(body.content),
    thumbnailUrl: body.thumbnailUrl ?? null,
    createdAt: now,
    updatedAt: now,
  };
  state.courses.push(course);
  return ok(course, CREATED);
}

const SECTION = 4;

/** Every category by name with its first courses; those without one last. */
function byCategory({ token, state }: Call): Answer {
  // As the API does: `Sales` and `sales` are one category.
  const same = (category: string | null) => category?.toLowerCase() ?? null;
  const named = new Map(state.courses.map((course) => [same(course.category), course.category]));
  const names = [...named.values()].sort((a, b) =>
    a === null || b === null ? Number(a === null) - Number(b === null) : a.localeCompare(b),
  );
  const items = names.map((category) => {
    const all = state.courses
      .filter((course) => same(course.category) === same(category))
      .sort((a, b) => a.title.toLowerCase().localeCompare(b.title.toLowerCase()));
    return {
      category,
      count: all.length,
      courses: all.slice(0, SECTION).map((course) => counted(token, course)),
    };
  });
  return ok({ items });
}

const ONE = String.raw`\/courses\/([^/]+)`;
const RULES = String.raw`${ONE}\/enrolment-rules`;
const at = (path: string): RegExp => new RegExp(`^${path}$`);
const MANAGE: Permission = 'courses.manage';
const ENROL: Permission = 'enrolments.manage';
const REPORT: Permission = 'progress.read';

/** A course as the report lists it: who is enrolled now, without deactivated people. */
function reported({ token, state, query }: Call, { id, title, published }: Course): ReportCourse {
  const people = peopleNow(token);
  const isGone = (userId: string) =>
    people.some((person) => person.id === userId && person.status === 'deactivated');
  const rows = state.enrolments.filter(
    (row) => row.courseId === id && row.removedAt === null && !isGone(row.userId),
  );
  // Which people are in a unit is not kept here: one unit has every third of them.
  const here = query.has('unit') ? rows.filter((_, at) => at % 3 === 0) : rows;
  const completed = here.filter((row) => row.completedAt !== null).length;
  return { id, title, published, learners: here.length, completed };
}

const ROUTES: readonly Route[] = [
  {
    method: 'GET',
    pattern: at('/courses'),
    access: MANAGE,
    run: (call) =>
      pageOf(
        found(call).map((course) => counted(call.token, course)),
        call.query,
      ),
  },
  { method: 'POST', pattern: at('/courses'), access: MANAGE, run: create },
  { method: 'GET', pattern: at('/course-categories'), access: MANAGE, run: byCategory },
  {
    method: 'GET',
    pattern: at(ONE),
    access: MANAGE,
    run: (call, [id]) => withCourse(call, id, (course) => ok(counted(call.token, course))),
  },
  {
    method: 'PATCH',
    pattern: at(ONE),
    access: MANAGE,
    run: (call, [id]) => withCourse(call, id, (course) => change(call, course)),
  },
  {
    method: 'GET',
    pattern: at(`${ONE}\\/modules`),
    access: MANAGE,
    run: (call, [id]) =>
      withCourse(call, id, (course) =>
        ok(readModules(call.token, course, isStarted(call, course))),
      ),
  },
  {
    method: 'PUT',
    pattern: at(`${ONE}\\/modules`),
    access: MANAGE,
    run: (call, [id]) =>
      withCourse(call, id, (course) =>
        saveModules(call.token, course, isStarted(call, course), call.body),
      ),
  },
  {
    method: 'POST',
    pattern: at(`${ONE}\\/(publish|unpublish)`),
    access: MANAGE,
    run: (call, [id, verb]) =>
      withCourse(call, id, (course) => setPublished(call, course, verb === 'publish')),
  },
  {
    method: 'PUT',
    pattern: at(`${ONE}\\/enrolments\\/([^/]+)`),
    access: ENROL,
    run: (call, [id, userId]) => withCourse(call, id, (course) => enrol(call, course, userId)),
  },
  {
    method: 'DELETE',
    pattern: at(`${ONE}\\/enrolments\\/([^/]+)`),
    access: ENROL,
    run: (call, [id, userId]) => withCourse(call, id, (course) => remove(call, course, userId)),
  },
  {
    method: 'GET',
    pattern: at(RULES),
    access: ENROL,
    run: (call, [id]) =>
      withCourse(call, id, () =>
        pageOf(
          call.state.rules.filter((rule) => rule.courseId === id),
          call.query,
        ),
      ),
  },
  {
    method: 'POST',
    pattern: at(`${RULES}\\/dry-run`),
    access: ENROL,
    run: (call, [id]) =>
      withCourse(call, id, (course) => dryRun(bookOf(call), course.id, call.body)),
  },
  {
    method: 'POST',
    pattern: at(RULES),
    access: ENROL,
    run: (call, [id]) =>
      withCourse(call, id, (course) => createRule(bookOf(call), course.id, call.body)),
  },
  {
    method: 'DELETE',
    pattern: at(`${RULES}\\/([^/]+)`),
    access: ENROL,
    run: (call, [id, ruleId]) =>
      withCourse(call, id, (course) => deleteRule(bookOf(call), course.id, ruleId)),
  },
  {
    method: 'GET',
    pattern: at('/progress/courses'),
    access: REPORT,
    run: (call) => {
      const unit = call.query.get('unit');
      return unit !== null && !hasUnitNow(call.token, unit)
        ? failure('not_found')
        : pageOf(
            found(call).map((course) => reported(call, course)),
            call.query,
          );
    },
  },
  {
    method: 'GET',
    pattern: at(`\\/progress${ONE}\\/learners`),
    access: REPORT,
    run: (call, [id]) =>
      withCourse(call, id, () =>
        pageOf(
          call.state.enrolments
            .filter((row) => row.courseId === id)
            .map(({ courseId: _courseId, ...row }) => row),
          call.query,
        ),
      ),
  },
];

const FAILED: Record<'broken' | 'forbidden', SentCode> = {
  broken: 'internal',
  forbidden: 'forbidden',
};

/** Enrolments that stand in published courses, and how many are completed, as the overview says. */
export function completionNow(token: string): { enrolments: number; completed: number } {
  const state = stateFor(token);
  const call: Call = { token, state, query: new URLSearchParams(), body: {} };
  const rows = state.courses
    .filter((course) => course.published)
    .map((course) => reported(call, course));
  const total = (of: (row: ReportCourse) => number) => rows.reduce((sum, row) => sum + of(row), 0);
  return { enrolments: total((row) => row.learners), completed: total((row) => row.completed) };
}

/** The failure a test asked for, for the other route the Analytics page reads. */
export function courseFailureNow(token: string): Answer | null {
  const mode = stateFor(token).failure;
  return mode === null || mode === 'down' ? null : failure(FAILED[mode]);
}

async function answer(req: IncomingMessage, url: URL): Promise<Answer | null> {
  const caller = whoCalls(req);
  if ('status' in caller) {
    return personaFailure(caller);
  }
  const { token } = caller;
  const state = stateFor(token);
  state.log.push(`${req.method} ${url.pathname}${url.search}`);
  if (state.failure !== null) {
    return state.failure === 'down' ? null : failure(FAILED[state.failure]);
  }
  for (const route of ROUTES) {
    const parts = route.method === req.method ? route.pattern.exec(url.pathname) : null;
    if (parts) {
      if (!permissionsNow(token).includes(route.access)) {
        return failure('forbidden');
      }
      const body = (await readJson(req)) as Partial<Course>;
      return route.run({ token, state, query: url.searchParams, body }, parts.slice(1));
    }
  }
  return failure('not_found');
}

async function answerControl(req: IncomingMessage, url: URL): Promise<Answer> {
  const token = url.searchParams.get('token') ?? '';
  const state = stateFor(token);
  if (url.pathname === LOG_PATH) {
    return ok({ log: state.log });
  }
  const command = (await readJson(req)) as CoursesControl;
  if (command.op === 'fail') {
    state.failure = command.mode;
  } else if (command.op === 'file') {
    fileCourses(state.courses);
  } else if (command.op === 'add_module') {
    const course = courseNow(token, command.id);
    if (course) {
      addModuleBehind(token, course, command.title);
    }
  } else {
    state.courses = state.courses.filter((course) => course.id !== command.id);
  }
  return ok({ status: 'ok' });
}

export const isCoursesPath = (pathname: string): boolean =>
  /^\/(__courses|courses|course-categories|progress)(\/|$)/.test(pathname);

/** Answers one course, enrolment or progress request, or one of a test's control requests. */
export async function answerCourses(
  req: IncomingMessage,
  res: ServerResponse,
  url: URL,
): Promise<void> {
  const isControl = url.pathname === CONTROL_PATH || url.pathname === LOG_PATH;
  const unreachable = tokenOf(req).startsWith(UNREACHABLE);
  const result = isControl ? await answerControl(req, url) : await answer(req, url);
  if (result === null || unreachable) {
    req.socket.destroy();
  } else {
    send(res, result);
  }
}
