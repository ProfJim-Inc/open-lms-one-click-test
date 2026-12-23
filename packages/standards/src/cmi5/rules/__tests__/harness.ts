import { readFileSync } from 'node:fs';
import { type Context, type Result, type Statement } from '../../../xapi/statement/types.js';
import { validateXapiStatement } from '../../../xapi/statement/validate.js';
import { readCmi5CourseStructure } from '../../course/read.js';
import { type Cmi5Course } from '../../course/types.js';
import { buildCmi5LaunchData } from '../../launch/launch-data.js';
import {
  CMI5_CATEGORY,
  CMI5_EXTENSIONS,
  CMI5_VERBS,
  type Cmi5Verb,
  type LaunchMode,
  MOVE_ON_CATEGORY,
  type MoveOn,
} from '../../vocabulary.js';
import { type CheckCmi5StatementsOptions, checkCmi5Statements } from '../check.js';
import { launchCmi5Au, startCmi5Registration } from '../registration.js';
import { type Cmi5LmsResult, type Cmi5Registration } from '../types.js';

export const T0 = Date.UTC(2026, 11, 22, 9, 0, 0);
export const SECOND = 1000;
export const REGISTRATION = '760e3480-ba55-4991-94b0-01820dbd23a2';
export const BASE = 'https://lms.example.org/cmi5/org-7/course-12';
export const ACTOR = {
  objectType: 'Agent' as const,
  account: { homePage: 'https://lms.example.org', name: 'learner-4410' },
};

const PUB = 'https://courses.example.org/cmi5/rocks';
export const IDS = {
  course: PUB,
  kinds: `${PUB}/blocks/kinds`,
  cycle: `${PUB}/blocks/cycle`,
  extra: `${PUB}/blocks/cycle/extra`,
  igneous: `${PUB}/aus/igneous`,
  sedimentary: `${PUB}/aus/sedimentary`,
  quiz: `${PUB}/aus/quiz`,
  reading: `${PUB}/aus/reading`,
};

export function course(): Cmi5Course {
  const xml = readFileSync(
    new URL('../../course/__fixtures__/nested-blocks.xml', import.meta.url),
    'utf8',
  );
  const result = readCmi5CourseStructure(xml);
  if (!result.ok) {
    throw new Error(JSON.stringify(result.problems));
  }
  return result.course;
}

/** Ids that are UUIDs, counted, so tests can predict them. */
export function counter(): () => string {
  let next = 0;
  return () => {
    next += 1;
    return `00000000-0000-4000-8000-${String(next).padStart(12, '0')}`;
  };
}

export function iso(ms: number): string {
  return new Date(ms).toISOString();
}

export function started(now = T0): Cmi5LmsResult {
  return startCmi5Registration(
    { registration: REGISTRATION, actor: ACTOR, activityIdBase: BASE, course: course() },
    { now, newId: counter() },
  );
}

export interface Launched {
  registration: Cmi5Registration;
  statements: Statement[];
  sessionId: string;
  publisherId: string;
  activityId: string;
}

export function launch(
  registration: Cmi5Registration,
  publisherId: string,
  options: {
    now?: number;
    launchMode?: LaunchMode;
    moveOn?: MoveOn;
    masteryScore?: number | null;
    sessionId?: string;
  } = {},
): Launched {
  const record = registration.aus.find((au) => au.publisherId === publisherId);
  if (record === undefined) {
    throw new Error(`no AU ${publisherId}`);
  }
  const sessionId = options.sessionId ?? `session-${registration.revision + 1}`;
  const launchData = buildCmi5LaunchData({
    activityId: record.activityId,
    actor: ACTOR,
    registration: REGISTRATION,
    sessionId,
    publisherId,
    launchMode: options.launchMode ?? 'Normal',
    moveOn: options.moveOn ?? record.moveOn,
    masteryScore: options.masteryScore === undefined ? record.masteryScore : options.masteryScore,
  });
  const result = launchCmi5Au(
    registration,
    { launchData, launchUrl: 'https://content.example.org/rocks/start.html' },
    { now: options.now ?? T0, newId: counter() },
  );
  return { ...result, sessionId, publisherId, activityId: record.activityId };
}

export interface StatementOptions {
  at?: number;
  result?: Result;
  masteryScore?: number;
  moveOnCategory?: boolean;
  cmi5Category?: boolean;
  id?: string;
}

let statementCount = 0;

function contextOf(
  launched: Pick<Launched, 'sessionId' | 'publisherId'>,
  options: StatementOptions,
): Context {
  const flagged = options.result?.success !== undefined || options.result?.completion !== undefined;
  const category = [];
  if (options.cmi5Category ?? true) {
    category.push({ id: CMI5_CATEGORY });
  }
  if (options.moveOnCategory ?? flagged) {
    category.push({ id: MOVE_ON_CATEGORY });
  }
  const extensions: Record<string, unknown> = { [CMI5_EXTENSIONS.sessionId]: launched.sessionId };
  if (options.masteryScore !== undefined) {
    extensions[CMI5_EXTENSIONS.masteryScore] = options.masteryScore;
  }
  return {
    registration: REGISTRATION,
    contextActivities: {
      ...(category.length === 0 ? {} : { category }),
      grouping: [{ id: launched.publisherId }],
    },
    extensions,
  };
}

/** A cmi5 defined statement from the AU of `launched`, right by default. */
export function auStatement(
  launched: Pick<Launched, 'sessionId' | 'publisherId' | 'activityId'>,
  verb: Cmi5Verb | string,
  options: StatementOptions = {},
): Statement {
  statementCount += 1;
  return {
    id: options.id ?? `10000000-0000-4000-8000-${String(statementCount).padStart(12, '0')}`,
    actor: ACTOR,
    verb: { id: verb in CMI5_VERBS ? CMI5_VERBS[verb as Cmi5Verb] : verb },
    object: { objectType: 'Activity', id: launched.activityId },
    ...(options.result === undefined ? {} : { result: options.result }),
    context: contextOf(launched, options),
    timestamp: iso(options.at ?? T0 + SECOND),
  };
}

/** The usual result of each AU verb (9.5). */
export const RESULTS: Partial<Record<Cmi5Verb, Result>> = {
  completed: { completion: true, duration: 'PT1M' },
  passed: { success: true, duration: 'PT1M' },
  failed: { success: false, duration: 'PT1M' },
  terminated: { duration: 'PT2M' },
};

export function check(
  registration: Cmi5Registration,
  statements: Statement[],
  options: Partial<CheckCmi5StatementsOptions> = {},
): ReturnType<typeof checkCmi5Statements> {
  for (const statement of statements) {
    const valid = validateXapiStatement(statement);
    if (!valid.ok) {
      throw new Error(`not valid xAPI: ${JSON.stringify(valid.problems)}`);
    }
  }
  return checkCmi5Statements(registration, course(), statements, {
    now: T0 + 5 * SECOND,
    graceSeconds: 60,
    newId: counter(),
    ...options,
  });
}

/** Runs the statements and returns the registration, failing the test if any is refused. */
export function accept(
  registration: Cmi5Registration,
  statements: Statement[],
  options: Partial<CheckCmi5StatementsOptions> = {},
): Cmi5Registration {
  const result = check(registration, statements, options);
  if (!result.ok) {
    throw new Error(`refused: ${JSON.stringify(result.problems)}`);
  }
  return result.registration;
}

export function codes(result: ReturnType<typeof checkCmi5Statements>): string[] {
  return result.ok ? [] : result.problems.map((problem) => problem.code);
}

/** A session of `publisherId` with initialized already accepted. */
export function initialized(
  publisherId = IDS.quiz,
  registration = started().registration,
): Launched {
  const launched = launch(registration, publisherId);
  return {
    ...launched,
    registration: accept(launched.registration, [
      auStatement(launched, 'initialized', { at: T0 + SECOND }),
    ]),
  };
}
