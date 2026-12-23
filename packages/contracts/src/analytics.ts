import { z } from 'zod';
import { CourseListQuery } from './courses/index.js';
import { ListOrgUnitsQuery, OrgUnitStep } from './org-units.js';
import { LearningFigures, OverviewCoverage, OverviewQuery } from './overview.js';

const Unit = z.guid();
const Count = z.number().int().min(0);

/** `unit`: only the people of this unit and the units below it. It must be one the caller reads. */
export const LearningSummaryQuery = OverviewQuery.extend({ unit: Unit.optional() });
export type LearningSummaryQuery = z.infer<typeof LearningSummaryQuery>;

const Happened = z.object({ enrolled: Count, completed: Count });

export const LearningDay = Happened.extend({
  /** The day is the 24 hours before this, so the last one ends at `asOf`. */
  to: z.iso.datetime(),
});
export type LearningDay = z.infer<typeof LearningDay>;

/** How learning went over a period, for every person the caller may see or for one unit of them. */
export const LearningSummary = z.object({
  asOf: z.iso.datetime(),
  period: z.object({ days: z.number().int(), from: z.iso.datetime(), to: z.iso.datetime() }),
  /** Whose figures these are: with a unit asked for, that unit alone. */
  covers: OverviewCoverage,
  unit: OrgUnitStep.nullable(),
  figures: LearningFigures,
  /** The same counts over the period just before, of the same length. */
  previous: Happened,
  /** One for each day of the period, oldest first. They add up to the figures. */
  daily: z.array(LearningDay),
});
export type LearningSummary = z.infer<typeof LearningSummary>;

/** Units to report on: the same choice of units as `ListOrgUnitsQuery`. */
export const UnitProgressQuery = ListOrgUnitsQuery;
export type UnitProgressQuery = z.infer<typeof UnitProgressQuery>;

/** How the people of a unit and the units below it are doing, counted as the completion rate is. */
export const UnitProgress = OrgUnitStep.extend({
  /** The units above it that the caller may see, from the top down. */
  path: z.array(OrgUnitStep),
  enrolments: Count,
  completed: Count,
});
export type UnitProgress = z.infer<typeof UnitProgress>;

export const UnitProgressList = z.object({
  items: z.array(UnitProgress),
  nextCursor: z.string().nullable(),
});
export type UnitProgressList = z.infer<typeof UnitProgressList>;

/** `unit`: count only the people of this unit and the units below it. */
export const ReportCourseListQuery = CourseListQuery.extend({ unit: Unit.optional() });
export type ReportCourseListQuery = z.infer<typeof ReportCourseListQuery>;
