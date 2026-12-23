import type { ReactNode } from 'react';

export type SkeletonVariant = 'text' | 'circle' | 'rect';

/** A CSS length: numbers are px. */
export type SkeletonSize = number | string;

export interface SkeletonProps {
  /** Shape: text lines, a circle (avatar, icon tile) or a rect (default). */
  variant?: SkeletonVariant;
  /** Width; defaults to 100% (40px for circles). Text lines take it as the block width. */
  width?: SkeletonSize;
  /** Height; defaults to 16px (rect), 12px (text line) or the width (circle). */
  height?: SkeletonSize;
  /** Text lines; the last of several lines is shorter. */
  lines?: number;
  /** Corner radius; defaults to the Maker default corner. */
  radius?: SkeletonSize;
  className?: string;
}

export interface SkeletonGroupProps {
  /** While true the fallback shows (after `delay`); when false the children fade in. */
  loading: boolean;
  /** What is loading, announced as "Loading {label}". */
  label: string;
  /** Skeleton layout shown while loading; match the real content's shape. */
  fallback: ReactNode;
  /** The loaded content. */
  children?: ReactNode;
  /** Wait this long (ms) before showing the skeleton, so fast loads never flash. Default 300. */
  delay?: number;
  /** Pass a stretched height (a grid row) down to the content, so a card fills its cell. */
  fill?: boolean;
  className?: string;
}

export type SkeletonPhase = 'waiting' | 'skeleton' | 'entering' | 'content';
