import { z } from 'zod';

/** The periods the overview counts over, in whole days back from the moment it is read. */
export const OVERVIEW_PERIODS = ['7', '30', '90'] as const;

// A closed list, matched as the text a query string holds: "7.0" or " 7" is not a period.
export const OverviewQuery = z.object({
  days: z.enum(OVERVIEW_PERIODS).default('30').transform(Number),
});
export type OverviewQuery = z.infer<typeof OverviewQuery>;

const Count = z.number().int().min(0);

/** Whose figures a group holds: the whole organisation, or these units and the units below. */
export const OverviewCoverage = z.union([
  z.object({ units: z.literal('all') }),
  z.object({ units: z.array(z.guid()).min(1) }),
]);
export type OverviewCoverage = z.infer<typeof OverviewCoverage>;

/**
 * Every group is always in the answer. `not_permitted`: the caller may not see it, so the screen
 * hides it. `not_built`: that part of the product is not there yet.
 */
const NotPermitted = z.object({ state: z.literal('not_permitted') });
const NotBuilt = z.object({ state: z.literal('not_built') });
const group = <F extends z.ZodType>(figures: F) =>
  z.discriminatedUnion('state', [
    z.object({ state: z.literal('ready'), covers: OverviewCoverage, figures }),
    NotPermitted,
    NotBuilt,
  ]);
// A part not designed yet has no figures to promise; it gains a `ready` shape when it is built.
const unbuiltGroup = z.discriminatedUnion('state', [NotPermitted, NotBuilt]);

export const PeopleFigures = z.object({
  active: Count,
  invited: Count,
  deactivated: Count,
});
export type PeopleFigures = z.infer<typeof PeopleFigures>;

export const LearningFigures = z.object({
  activeLearners: z.object({ last7Days: Count, last30Days: Count }),
  enrolled: Count,
  completed: Count,
  completion: z.object({
    completed: Count,
    enrolments: Count,
    /** `completed / enrolments`; null when there is no enrolment to complete. */
    rate: z.number().min(0).max(1).nullable(),
  }),
});
export type LearningFigures = z.infer<typeof LearningFigures>;

export const CourseFigures = z.object({ published: Count, draft: Count });
export type CourseFigures = z.infer<typeof CourseFigures>;

/**
 * Each kind opens a list that holds what it counts. The answer is parsed with this schema, so a
 * new kind is added here together with the screen that shows it.
 */
export const ATTENTION_KINDS = ['invited_not_signed_in'] as const;
export const AttentionKind = z.enum(ATTENTION_KINDS);
export type AttentionKind = z.infer<typeof AttentionKind>;

export const AttentionItem = z.object({
  kind: AttentionKind,
  count: Count.min(1),
  /** The age past which an item counts, so the screen's words match the rule. */
  olderThanDays: z.number().int().min(1).optional(),
});
export type AttentionItem = z.infer<typeof AttentionItem>;

export const Overview = z.object({
  /** The moment every figure was read at, in one snapshot. */
  asOf: z.iso.datetime(),
  /** Counts "in the period" fall in `[from, to)`; `to` is `asOf`. */
  period: z.object({ days: z.number().int(), from: z.iso.datetime(), to: z.iso.datetime() }),
  people: group(PeopleFigures),
  learning: group(LearningFigures),
  courses: group(CourseFigures),
  /** Past their due date. No enrolment has a due date yet. */
  overdue: unbuiltGroup,
  /** Only kinds with something to act on, in the order of `ATTENTION_KINDS`. */
  attention: z.array(AttentionItem),
});
export type Overview = z.infer<typeof Overview>;
