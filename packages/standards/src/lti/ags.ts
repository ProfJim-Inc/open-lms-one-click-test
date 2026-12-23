import { z } from 'zod';

export const ACTIVITY_PROGRESS = [
  'Initialized',
  'Started',
  'InProgress',
  'Submitted',
  'Completed',
] as const;
export const GRADING_PROGRESS = [
  'FullyGraded',
  'Pending',
  'PendingManual',
  'Failed',
  'NotReady',
] as const;

export const MAX_COMMENT = 4000;

// Postgres text cannot hold a NUL, so one is refused here instead of failing when it is stored.
const storable = (text: string): boolean => !text.includes('\0');
const NUL_REFUSED = 'must not contain a NUL character';

// The format allows times Postgres refuses: a year 0, an offset past any real one (14 hours is the
// furthest in use), or endless fractions of a second.
const MAX_TIMESTAMP = 64;
const STORABLE_TIME = /^(?!0000).*(?:Z|[+-](?:0\d|1[0-3]):\d\d|[+-]14:00)$/;

/**
 * A score as AGS 2.0 sends it. The timestamp stays text: a Date would drop the microseconds
 * that tell two updates apart, and the database compares it at full precision.
 */
export const Score = z
  .object({
    userId: z.string().min(1).max(255).refine(storable, NUL_REFUSED),
    scoreGiven: z.number().finite().min(0).optional(),
    scoreMaximum: z.number().finite().positive().optional(),
    comment: z
      .string()
      .refine(storable, NUL_REFUSED)
      .transform((text) => text.slice(0, MAX_COMMENT))
      .optional(),
    timestamp: z.iso.datetime({ offset: true }).max(MAX_TIMESTAMP).regex(STORABLE_TIME),
    activityProgress: z.enum(ACTIVITY_PROGRESS),
    gradingProgress: z.enum(GRADING_PROGRESS),
  })
  .refine((s) => s.scoreGiven === undefined || s.scoreMaximum !== undefined, {
    message: 'scoreMaximum is needed with scoreGiven',
    path: ['scoreMaximum'],
  })
  .refine((s) => Number.isFinite((s.scoreGiven ?? 0) / (s.scoreMaximum ?? 1)), {
    message: 'scoreGiven is too large for this scoreMaximum',
    path: ['scoreGiven'],
  });
export type Score = z.infer<typeof Score>;

export type ScoreResult = { ok: true; score: Score } | { ok: false; problems: string[] };

export function readScore(body: unknown): ScoreResult {
  const parsed = Score.safeParse(body);
  if (parsed.success) {
    return { ok: true, score: parsed.data };
  }
  return {
    ok: false,
    problems: parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`),
  };
}

/** What a score means for the attempt, in the terms SCORM outcomes are recorded in. */
export interface ScoreOutcome {
  /** The tool says the learner finished the activity. */
  completed: boolean;
  /** `scoreGiven / scoreMaximum`, or null when no score was given. Above 1 is extra credit. */
  scoreScaled: number | null;
  /** Grading is done: the score will not change unless the learner tries again. */
  final: boolean;
}

const SIGNIFICANT_DIGITS = 12;

/** The parts of a score that say how it went, as they were sent or as they were kept. */
interface Scored {
  scoreGiven?: number | null;
  scoreMaximum?: number | null;
  activityProgress: string;
  gradingProgress: string;
}

export function scoreOutcome(score: Scored): ScoreOutcome {
  const { scoreGiven, scoreMaximum } = score;
  const scoreScaled =
    typeof scoreGiven === 'number' && typeof scoreMaximum === 'number'
      ? Number((scoreGiven / scoreMaximum).toPrecision(SIGNIFICANT_DIGITS))
      : null;
  return {
    // Submitted means the learner may still submit again, so only Completed ends the activity.
    completed: score.activityProgress === 'Completed',
    scoreScaled,
    final: score.gradingProgress === 'FullyGraded',
  };
}

/** The filters of a line item container request (AGS 2.0, 3.2.4). */
export const LineItemQuery = z.object({
  resource_link_id: z.string().max(255).optional(),
  resource_id: z.string().max(255).optional(),
  tag: z.string().max(255).optional(),
  limit: z.coerce.number().int().min(1).max(1000).optional(),
});
export type LineItemQuery = z.infer<typeof LineItemQuery>;

/** A line item as the service answers it. */
export interface LineItem {
  id: string;
  label: string;
  scoreMaximum: number;
  resourceLinkId: string;
  resourceId?: string;
  tag?: string;
}
