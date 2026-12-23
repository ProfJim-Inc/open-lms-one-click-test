// The learning summary and units routes of the mock API: the same paths, statuses and error codes
// as the real ones (apps/api/src/routes/progress-summary.ts). The Analytics page reads both.
import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  LearningSummaryQuery,
  UnitProgressQuery,
  type LearningDay,
  type LearningSummary,
} from '@open-lms/contracts';
import { completionNow, courseFailureNow } from './admin-courses.ts';
import { failure, type Answer } from './answers.ts';
import { findUnit, listUnits, type Scope } from './org-tree-read.ts';
import { treeNow } from './org-tree.ts';
import { permissionsNow, personaFailure, send, tokenOf, whoCalls } from './people.ts';
import { PEOPLE, UNREACHABLE, type MockPerson } from './personas.ts';

const NONCE = /~.*$/;
const DAY_MS = 86_400_000;
const NEEDED = 'progress.read';
const SHARES = [0.86, 0.52, 0.71, 0.64, 0.93, 0.48];

/** The units this person reads progress in, or null when there are none. */
function reachOf(token: string): Scope | null {
  if (permissionsNow(token).includes(NEEDED)) {
    return 'all';
  }
  const people: Record<string, MockPerson | undefined> = PEOPLE;
  const units = (people[token.replace(NONCE, '')]?.unitRoles ?? [])
    .filter((held) => held.permissions.includes(NEEDED))
    .map((held) => held.orgUnitId);
  return units.length > 0 ? units : null;
}

// Each unit has its own numbers, the same on every run: they come from the digits of its id.
const seedOf = (id: string): number => Number(id.slice(-4));
function standingOf(id: string): { enrolments: number; completed: number } {
  const enrolments = 12 + ((seedOf(id) * 37) % 180);
  const share = SHARES[seedOf(id) % SHARES.length] ?? 1;
  return { enrolments, completed: Math.round(enrolments * share) };
}

/** Busy weekdays, quiet weekends and a slow rise, `daysAgo` days back. */
function dayOf(daysAgo: number, size: number): Pick<LearningDay, 'enrolled' | 'completed'> {
  const quiet = daysAgo % 7 < 2 ? 0.3 : 1;
  const rise = 1.3 - daysAgo / 200;
  const wave = (step: number) => 1 + Math.sin(daysAgo / step) / 3;
  return {
    enrolled: Math.round(size * quiet * rise * wave(3)),
    completed: Math.round(size * 0.7 * quiet * rise * wave(5)),
  };
}

type Totals = Pick<LearningDay, 'enrolled' | 'completed'>;
const sumOf = (days: readonly Totals[]): Totals => ({
  enrolled: days.reduce((sum, day) => sum + day.enrolled, 0),
  completed: days.reduce((sum, day) => sum + day.completed, 0),
});

type Unit = LearningSummary['unit'];

/** The enrollments that stand now. */
function completionOf(token: string, scope: Scope, unit: Unit) {
  const everyone = scope === 'all' && unit === null;
  const first = scope === 'all' ? '' : (scope[0] ?? '');
  const { enrolments, completed } = everyone ? completionNow(token) : standingOf(unit?.id ?? first);
  return { enrolments, completed, rate: enrolments === 0 ? null : completed / enrolments };
}

function coverageOf(scope: Scope, unit: Unit): LearningSummary['covers'] {
  if (unit) {
    return { units: [unit.id] };
  }
  return { units: scope === 'all' ? 'all' : [...scope] };
}

/** The period and the one before it, for everyone or for a few people. */
function periodOf(days: number, everyone: boolean) {
  const now = Date.now();
  const moment = (daysAgo: number) => new Date(now - daysAgo * DAY_MS).toISOString();
  const each = (from: number) =>
    Array.from({ length: days }, (_, at) => from - at).map((daysAgo) => ({
      to: moment(daysAgo),
      ...dayOf(daysAgo, everyone ? 14 : 3),
    }));
  return {
    asOf: moment(0),
    period: { days, from: moment(days), to: moment(0) },
    daily: each(days - 1),
    previous: sumOf(each(2 * days - 1)),
  };
}

function summary(token: string, scope: Scope, url: URL): Answer {
  const query = LearningSummaryQuery.safeParse(Object.fromEntries(url.searchParams));
  if (!query.success) {
    return failure('validation_failed', [{ path: 'query.days', message: 'mock: bad query' }]);
  }
  const { days, unit: id } = query.data;
  const found = id === undefined ? null : findUnit(treeNow(token), scope, id);
  if (id !== undefined && found === null) {
    return failure('not_found');
  }
  const unit = found && { id: found.id, name: found.name };
  const everyone = scope === 'all' && unit === null;
  const counted = periodOf(days, everyone);
  const body: LearningSummary = {
    ...counted,
    covers: coverageOf(scope, unit),
    unit,
    figures: {
      ...sumOf(counted.daily),
      activeLearners: everyone
        ? { last7Days: 46, last30Days: 118 }
        : { last7Days: 2, last30Days: 3 },
      completion: completionOf(token, scope, unit),
    },
  };
  return { status: 200, body };
}

function units(token: string, scope: Scope, url: URL): Answer {
  const query = UnitProgressQuery.safeParse(Object.fromEntries(url.searchParams));
  if (!query.success) {
    return failure('validation_failed', [{ path: 'query.q', message: 'mock: bad query' }]);
  }
  const page = listUnits(treeNow(token), scope, query.data);
  return page === null
    ? failure('not_found')
    : {
        status: 200,
        body: {
          items: page.items.map(({ id, name, path }) => ({ id, name, path, ...standingOf(id) })),
          nextCursor: page.nextCursor,
        },
      };
}

type Read = (token: string, scope: Scope, url: URL) => Answer;
function answerWith(read: Read) {
  return (req: IncomingMessage, res: ServerResponse, url: URL): void => {
    const caller = whoCalls(req);
    if (tokenOf(req).startsWith(UNREACHABLE)) {
      req.socket.destroy();
    } else if ('status' in caller) {
      send(res, personaFailure(caller));
    } else {
      const scope = reachOf(caller.token);
      const refused = courseFailureNow(caller.token) ?? (scope ? null : failure('forbidden'));
      send(res, refused ?? read(caller.token, scope ?? [], url));
    }
  };
}

export const answerSummary = answerWith(summary);
export const answerUnitProgress = answerWith(units);
