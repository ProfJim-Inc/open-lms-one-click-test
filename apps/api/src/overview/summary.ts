import { type LearningSummary, type LearningSummaryQuery } from '@open-lms/contracts';
import {
  readLearningSummary,
  unitVisible,
  type Database,
  type SummaryFigures,
  type UnitScope,
} from '@open-lms/db';
import { coverageOf, learningFigures } from './answer.js';
import { type ShortCache } from './cache.js';

export type SummaryCache = ShortCache<SummaryFigures | undefined>;

// Whom the caller may see is in the key beside the unit asked for, so an answer is only given
// again to someone the same check would let through.
const keyOf = (scope: UnitScope, { days, unit }: LearningSummaryQuery): string =>
  JSON.stringify([scope.organisationId, coverageOf(scope), days, unit?.toLowerCase() ?? null]);

export function toSummary(scope: UnitScope, days: number, found: SummaryFigures): LearningSummary {
  const { asOf, from, unit, learning, previous, daily } = found;
  return {
    asOf: asOf.toISOString(),
    period: { days, from: from.toISOString(), to: asOf.toISOString() },
    covers: unit ? { units: [unit.id] } : coverageOf(scope),
    unit,
    figures: learningFigures(learning),
    previous,
    daily: daily.map((day) => ({ ...day, to: day.to.toISOString() })),
  };
}

/**
 * How learning went, for the people in scope or one unit of them; read at most once
 * a minute. Nothing when the unit is not one the scope covers.
 */
export async function summaryFor(
  db: Database,
  cache: SummaryCache,
  scope: UnitScope,
  query: LearningSummaryQuery,
): Promise<LearningSummary | undefined> {
  const { days, unit: unitId } = query;
  // Asked each time: a unit moved away since the answer was kept is no longer theirs to see.
  if (unitId !== undefined && !(await unitVisible(db, scope, unitId))) {
    return undefined;
  }
  const found = await cache.get(keyOf(scope, query), () =>
    readLearningSummary(db, { scope, days, unitId }),
  );
  return found && toSummary(scope, days, found);
}
