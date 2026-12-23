import { and, eq } from 'drizzle-orm';
import { type Transaction } from '../audit.js';
import { type UnitStep } from '../org-units-read.js';
import { orgUnits } from '../schema.js';
import { type Database } from '../sign-in.js';
import { unitInScope, type UnitScope } from '../unit-scope.js';
import { countEachDay, sumOf, type Happened } from './daily.js';
import { countLearning, type LearningCounts } from './learning.js';
import { inSnapshot } from './snapshot.js';

const WEEK = 7;
const MONTH = 30;

export interface SummaryAsk {
  /** Whose learning the caller may see. */
  scope: UnitScope;
  /** The period, in days back from the snapshot. */
  days: number;
  /** Only this unit and the units below it. */
  unitId?: string;
}

export interface SummaryFigures {
  asOf: Date;
  from: Date;
  unit: UnitStep | null;
  learning: LearningCounts;
  previous: Happened;
  daily: (Happened & { to: Date })[];
}

async function unitOf(tx: Transaction, scope: UnitScope, id: string): Promise<UnitStep | null> {
  const [unit] = await tx
    .select({ id: orgUnits.id, name: orgUnits.name })
    .from(orgUnits)
    .where(
      and(
        eq(orgUnits.organisationId, scope.organisationId),
        eq(orgUnits.id, id),
        unitInScope(scope, orgUnits.id),
      ),
    );
  return unit ?? null;
}

/**
 * How learning went over a period, from one snapshot. Nothing (`undefined`) when the unit asked
 * for is not one the scope covers; whether it is, is read in the same snapshot as its figures.
 */
export function readLearningSummary(
  db: Database,
  { scope, days, unitId }: SummaryAsk,
): Promise<SummaryFigures | undefined> {
  return inSnapshot(db, async (tx, { asOf, daysBefore }) => {
    const unit = unitId === undefined ? null : await unitOf(tx, scope, unitId);
    if (unitId !== undefined && unit === null) {
      return undefined;
    }
    const people = unit ? { ...scope, units: [unit.id] } : scope;
    const since = (daysBack: number) => ({ from: daysBefore(daysBack), to: asOf });
    const learning = await countLearning(tx, people, {
      period: since(days),
      week: since(WEEK),
      month: since(MONTH),
    });
    // The period and the one before it are read together, then told apart.
    const both = await countEachDay(tx, people, { ...since(2 * days), days: 2 * days });
    const daily = both.slice(days).map((day, at) => ({ ...day, to: daysBefore(days - 1 - at) }));
    return {
      asOf,
      from: daysBefore(days),
      unit,
      learning,
      previous: sumOf(both.slice(0, days)),
      daily,
    };
  });
}
