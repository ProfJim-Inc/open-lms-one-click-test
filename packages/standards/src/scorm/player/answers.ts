/** Why the content cannot save. `offline` and `too_large` can pass; the others are for good. */
export type StopReason =
  'superseded' | 'ended' | 'not_allowed' | 'refused' | 'offline' | 'too_large';

export type PlayerEvent =
  { event: 'ready' | 'saved' | 'finished' } | { event: 'stopped'; reason: StopReason };

const REASONS: Readonly<Record<string, StopReason>> = {
  launch_superseded: 'superseded',
  conflict: 'ended',
  not_found: 'not_allowed',
  not_enrolled: 'not_allowed',
  deactivated: 'not_allowed',
  course_not_published: 'not_allowed',
};

export const reasonFor = (code: string | undefined): StopReason => REASONS[code ?? ''] ?? 'refused';

/** Whether the same request may get through later. */
export const canRetry = (status: number): boolean =>
  status >= 500 || status === 429 || status === 408;

const RETRY_AFTER = [1_000, 2_000, 5_000, 15_000, 30_000];
export const OFFLINE_AFTER = 3;

/** How long to wait after so many failures in a row. */
export const waitAfter = (failures: number): number =>
  RETRY_AFTER[Math.min(failures, RETRY_AFTER.length) - 1];
