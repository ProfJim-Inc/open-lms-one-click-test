import type { JSX, ReactNode } from 'react';
import { useExamplePreview } from '../../examples/preview';
import { SkeletonGroup } from '../Skeleton/SkeletonGroup';

interface ExampleLoadingProps {
  label: string;
  fallback: ReactNode;
  children: ReactNode;
}

/**
 * The real loading pattern for examples: a SkeletonGroup driven by the preview's
 * "Simulate loading" switch; the content remounts (and replays its motion) when it ends.
 */
export function ExampleLoading({ label, fallback, children }: ExampleLoadingProps): JSX.Element {
  const { loading } = useExamplePreview();
  return (
    <SkeletonGroup loading={loading} label={label} fallback={fallback}>
      {children}
    </SkeletonGroup>
  );
}
