import {
  type AttentionItem,
  type LearningFigures,
  type Overview,
  type OverviewCoverage,
} from '@open-lms/contracts';
import {
  INVITED_ATTENTION_DAYS,
  readOverview,
  type Database,
  type LearningCounts,
  type OverviewAsk,
  type OverviewFigures,
  type UnitScope,
} from '@open-lms/db';
import { type Principal } from '../auth/principal.js';
import { type Scopes } from '../http/access.js';
import { type ShortCache } from './cache.js';

const NOT_PERMITTED = { state: 'not_permitted' } as const;
const NOT_BUILT = { state: 'not_built' } as const;
const ORGANISATION: OverviewCoverage = { units: 'all' };

/** Who is asking, and the units each of their unit permissions reaches. */
export interface OverviewCaller {
  principal: Principal;
  scopes: Scopes;
}

// Sorted, so two callers who reach the same units ask the same thing.
export const coverageOf = (scope: UnitScope): OverviewCoverage =>
  scope.units === 'all' ? ORGANISATION : { units: [...scope.units].sort() };

/** What may be read for this caller. Everything the figures depend on is in it. */
export function askFor({ principal, scopes }: OverviewCaller, days: number): OverviewAsk {
  return {
    organisationId: principal.organisationId,
    days,
    people: scopes['people.read'],
    learning: scopes['progress.read'],
    courses: principal.permissions.includes('courses.manage'),
  };
}

// The ask decides every figure, so two callers with the same ask may share one answer.
export const cacheKeyOf = (ask: OverviewAsk): string =>
  JSON.stringify([
    ask.organisationId,
    ask.days,
    ask.people ? coverageOf(ask.people) : null,
    ask.learning ? coverageOf(ask.learning) : null,
    ask.courses === true,
  ]);

function attentionOf(figures: OverviewFigures): AttentionItem[] {
  const items: AttentionItem[] = [];
  if (figures.invitedNotSignedIn) {
    items.push({
      kind: 'invited_not_signed_in',
      count: figures.invitedNotSignedIn,
      olderThanDays: INVITED_ATTENTION_DAYS,
    });
  }
  return items;
}

export function learningFigures(counts: LearningCounts): LearningFigures {
  const { enrolments, completed } = counts.completion;
  return {
    ...counts,
    completion: { enrolments, completed, rate: enrolments === 0 ? null : completed / enrolments },
  };
}

const ready = <F>(scope: UnitScope | undefined, figures: F | undefined) =>
  scope && figures !== undefined
    ? { state: 'ready' as const, covers: coverageOf(scope), figures }
    : NOT_PERMITTED;

export function toOverview(ask: OverviewAsk, figures: OverviewFigures): Overview {
  const organisation = { organisationId: ask.organisationId, units: 'all' as const };
  const learning = figures.learning && learningFigures(figures.learning);
  return {
    asOf: figures.asOf.toISOString(),
    period: { days: ask.days, from: figures.from.toISOString(), to: figures.asOf.toISOString() },
    people: ready(ask.people, figures.people),
    learning: ready(ask.learning, learning),
    courses: ready(ask.courses ? organisation : undefined, figures.courses),
    // Not permitted comes first: a caller is not told which parts exist that they cannot open.
    overdue: ask.learning ? NOT_BUILT : NOT_PERMITTED,
    attention: attentionOf(figures),
  };
}

/** The overview for this caller, read at most once a minute for callers who see the same. */
export async function overviewFor(
  db: Database,
  cache: ShortCache<OverviewFigures>,
  caller: OverviewCaller,
  days: number,
): Promise<Overview> {
  const ask = askFor(caller, days);
  const figures = await cache.get(cacheKeyOf(ask), () => readOverview(db, ask));
  return toOverview(ask, figures);
}
