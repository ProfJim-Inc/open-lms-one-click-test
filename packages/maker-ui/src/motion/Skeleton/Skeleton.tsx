import { useTheme } from '@mui/material/styles';
import { useEffect, useRef } from 'react';
import type { CSSProperties, JSX } from 'react';
import { motionDurations } from '../motion.tokens';
import { useMotionReduced } from '../shared/MotionPreference';
import { SkeletonBlock, SkeletonLines } from './Skeleton.styles';
import type { SkeletonProps, SkeletonSize, SkeletonVariant } from './Skeleton.types';

const LAST_LINE_WIDTH = '60%';
const DEFAULT_HEIGHT: Record<SkeletonVariant, number> = { rect: 16, text: 12, circle: 40 };

/** Negative delay that puts a newly mounted sweep in phase with the shared page clock. */
export function shimmerPhaseDelay(now: number): string {
  return `-${Math.round(now % motionDurations.shimmer)}ms`;
}

function toCss(size: SkeletonSize | undefined): string | undefined {
  return typeof size === 'number' ? `${size}px` : size;
}

interface BlockProps {
  style: CSSProperties;
  variant: SkeletonVariant;
}

function Block({ style, variant }: BlockProps): JSX.Element {
  const reduced = useMotionReduced();
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (ref.current && !reduced) {
      ref.current.style.animationDelay = shimmerPhaseDelay(performance.now());
    }
  }, [reduced]);
  return (
    <SkeletonBlock
      ref={ref}
      data-maker-skeleton={variant}
      data-motion={reduced ? 'static' : 'shimmer'}
      style={style}
    />
  );
}

function blockStyle(props: SkeletonProps, radius: number): CSSProperties {
  const variant = props.variant ?? 'rect';
  const circle = variant === 'circle';
  const width = toCss(props.width) ?? (circle ? `${DEFAULT_HEIGHT.circle}px` : '100%');
  const borderRadius = circle ? '50%' : (toCss(props.radius) ?? `${radius}px`);
  const height = toCss(props.height);
  if (circle && height === undefined) {
    return { width, height: 'auto', aspectRatio: '1', borderRadius };
  }
  return { width, height: height ?? `${DEFAULT_HEIGHT[variant]}px`, borderRadius };
}

/** A placeholder block shaped like the content it stands in for. Decorative: aria-hidden. */
export function Skeleton(props: SkeletonProps): JSX.Element {
  const theme = useTheme();
  const { variant = 'rect', lines = 1, className } = props;
  const style = blockStyle(props, theme.maker.corner.default);
  if (variant !== 'text') {
    return (
      <span aria-hidden="true" className={className} style={{ display: 'contents' }}>
        <Block style={style} variant={variant} />
      </span>
    );
  }
  return (
    <SkeletonLines aria-hidden="true" className={className} style={{ width: style.width }}>
      {Array.from({ length: lines }, (_, i) => (
        <Block
          key={i}
          variant="text"
          style={{ ...style, width: lines > 1 && i === lines - 1 ? LAST_LINE_WIDTH : '100%' }}
        />
      ))}
    </SkeletonLines>
  );
}
