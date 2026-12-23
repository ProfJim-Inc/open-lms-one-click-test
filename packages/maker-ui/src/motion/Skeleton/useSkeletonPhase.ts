import { useEffect, useState } from 'react';
import type { SkeletonPhase } from './Skeleton.types';

export interface SkeletonPhaseOptions {
  loading: boolean;
  delay: number;
  /** How long the content's entrance runs. */
  enterMs: number;
  reduced: boolean;
}

// A first mount while loading shows the skeleton at once: a page never paints a blank region.
// The delay is for reloads, so a quick refetch of content on screen never flashes a skeleton.
function initialPhase(loading: boolean): SkeletonPhase {
  return loading ? 'skeleton' : 'content';
}

/** Phase after `loading` changes: no entrance for fast loads, a rise-in when a skeleton showed. */
export function nextPhase(phase: SkeletonPhase, loading: boolean, reduced: boolean): SkeletonPhase {
  if (loading) {
    return phase === 'skeleton' ? 'skeleton' : 'waiting';
  }
  if (phase === 'skeleton' && !reduced) {
    return 'entering';
  }
  return 'content';
}

/** Timer to the next phase, if the current one moves on by itself. */
export function timedStep(
  phase: SkeletonPhase,
  options: SkeletonPhaseOptions,
): [SkeletonPhase, number] | null {
  if (phase === 'waiting') {
    return ['skeleton', options.delay];
  }
  if (phase === 'entering') {
    return ['content', options.enterMs];
  }
  return null;
}

/**
 * Drives SkeletonGroup: waiting → skeleton (after delay) → entering (the content replaces the
 * skeleton in the same frame and rises in) → content. Reduced motion skips the entrance.
 */
export function useSkeletonPhase(options: SkeletonPhaseOptions): SkeletonPhase {
  const { loading, delay, reduced } = options;
  const [phase, setPhase] = useState<SkeletonPhase>(() => initialPhase(loading));
  const [seenLoading, setSeenLoading] = useState(loading);
  if (seenLoading !== loading) {
    setSeenLoading(loading);
    setPhase(loading && delay <= 0 ? 'skeleton' : nextPhase(phase, loading, reduced));
  } else if (reduced && phase === 'entering') {
    setPhase('content');
  }
  useEffect(() => {
    const step = timedStep(phase, options);
    if (!step) {
      return undefined;
    }
    const timer = setTimeout(() => setPhase(step[0]), step[1]);
    return () => clearTimeout(timer);
  }, [phase]); // re-arm only when the phase changes
  return phase;
}
