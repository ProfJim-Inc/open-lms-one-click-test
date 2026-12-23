import type { JSX } from 'react';
import { motionDurations } from '../motion.tokens';
import { useMotionReduced } from '../shared/MotionPreference';
import { visuallyHidden } from '../shared/visuallyHidden';
import type { SkeletonGroupProps } from './Skeleton.types';
import { GroupContent, GroupRoot, GroupSkeleton } from './SkeletonGroup.styles';
import { useSkeletonPhase } from './useSkeletonPhase';

const DEFAULT_DELAY = 300;

/** The group's phase on Maker timings, and which layer shows in it. */
function useGroupLayers(loading: boolean, delay: number) {
  const phase = useSkeletonPhase({
    loading,
    delay,
    enterMs: motionDurations.emphasised,
    reduced: useMotionReduced(),
  });
  return {
    phase,
    // Mounted (hidden) while waiting too, so the region keeps the skeleton's height.
    showSkeleton: loading,
    showContent: !loading,
  };
}

/**
 * Accessible loading region: a polite "Loading {label}" status, aria-busy, a skeleton
 * that waits `delay` before showing. When loading ends the children replace the skeleton in the
 * same frame and rise in: no overlap, and no empty frame that collapses the page height.
 * Fast loads show the children as they are.
 */
export function SkeletonGroup({
  loading,
  label,
  fallback,
  children,
  delay = DEFAULT_DELAY,
  fill,
  className,
}: SkeletonGroupProps): JSX.Element {
  const { phase, showSkeleton, showContent } = useGroupLayers(loading, delay);
  return (
    <>
      <span role="status" style={visuallyHidden}>
        {loading ? `Loading ${label}` : ''}
      </span>
      <GroupRoot
        className={className}
        aria-busy={loading}
        data-phase={phase}
        data-fill={fill || undefined}
        data-testid="maker-skeleton-group"
      >
        {showContent && (
          <GroupContent
            data-motion={phase === 'entering' ? 'reveal' : 'none'}
            data-fill={fill || undefined}
          >
            {children}
          </GroupContent>
        )}
        {showSkeleton && (
          <GroupSkeleton aria-hidden="true" data-phase={phase} data-fill={fill || undefined}>
            {fallback}
          </GroupSkeleton>
        )}
      </GroupRoot>
    </>
  );
}
