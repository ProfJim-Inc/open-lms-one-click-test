import type { HTMLAttributes, ReactNode, Ref } from 'react';

/** Every string CompactPager renders; pass a partial set to translate. */
export interface CompactPagerLabels {
  /** Name of the `nav` landmark. */
  nav: string;
  first: string;
  previous: string;
  next: string;
  last: string;
  /** Visible position, "3 / 12". */
  position: (page: number, pages: number) => string;
  /** Spoken position, "Page 3 of 12". */
  positionLabel: (page: number, pages: number) => string;
}

/** What a jump picker receives (PR 07's SearchSelect plugs in here). */
export interface CompactPagerJumpProps {
  page: number;
  pages: number;
  onPageChange: (page: number) => void;
}

export interface CompactPagerProps extends Omit<HTMLAttributes<HTMLElement>, 'onChange'> {
  /** Current 1-based page; clamped for display. */
  page: number;
  /** Page count; at least 1. */
  pages: number;
  onPageChange: (page: number) => void;
  /**
   * `icons` (default): « ‹ 3 / 12 › ». `text`: first and last as text buttons at the two ends
   * ("Newest" … "Oldest"), with ‹ 3 / 12 › centred between them (v14 version history footer).
   */
  ends?: 'icons' | 'text';
  /** Renders a jump picker after the steps. */
  jumpSlot?: (props: CompactPagerJumpProps) => ReactNode;
  /** Translated strings; missing keys use the English defaults. */
  labels?: Partial<CompactPagerLabels>;
  ref?: Ref<HTMLElement>;
}
