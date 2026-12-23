import type { LaunchResponse } from '@open-lms/contracts';

const NEAR_END_SECONDS = 2;

/** Where to start playing: where the learner stopped, or the start when that is no use. */
export function resumeAt(launch: LaunchResponse, realDuration: number): number {
  const at = launch.resumePositionSeconds;
  const typed = launch.content.kind === 'video' ? launch.content.durationSeconds : null;
  const end = Number.isFinite(realDuration) ? realDuration : Infinity;
  // The server stores no position past the typed length, so that value is not a real place.
  const useless = at >= end - NEAR_END_SECONDS || at >= (typed ?? Infinity);
  return launch.attempt.completedAt !== null || useless ? 0 : at;
}
