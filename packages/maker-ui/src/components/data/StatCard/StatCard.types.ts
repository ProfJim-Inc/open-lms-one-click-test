import type { ElementType, HTMLAttributes, ReactNode, Ref } from 'react';
import type { StatDeltaInput } from './statDelta';

/** Icon tile fill: teal (default), success, lilac (additive stat tint) or warning. */
export type StatIconTone = 'teal' | 'success' | 'lilac' | 'warning';

/** The change shown beside the note; `locale` comes from the card. */
export type StatDelta = Omit<StatDeltaInput, 'locale'>;

export interface StatCardProps extends HTMLAttributes<HTMLDivElement> {
  /** What is counted. */
  label: string;
  /** The number; `null` when unknown, shown as "—" (never 0). */
  value: number | null;
  /** Small unit after the value, e.g. "min". */
  unit?: string;
  /** Intl options for the value (percent, compact …). */
  format?: Intl.NumberFormatOptions;
  /** Formats the value instead of `format`, e.g. "<$0.01" for a tiny amount. */
  formatValue?: (value: number) => string;
  locale?: string;
  /** Change against a period, as a toned pill with a spoken sentence. */
  delta?: StatDelta;
  /** Line under the value, after the delta. */
  note?: ReactNode;
  /** Decorative glyph in the top-right tile. */
  icon?: ReactNode;
  iconTone?: StatIconTone;
  /** A small trend graphic beside the value (about 96 × 32). */
  sparkline?: ReactNode;
  /** Shows the stat-card skeleton until false. */
  loading?: boolean;
  /**
   * Makes the whole card a link (v14 `button.stat`): compact padding, a lift on hover and a
   * focus ring. The link is named by the card's text.
   */
  href?: string;
  /** Router link for `href`, e.g. Next's Link; a plain anchor otherwise. */
  linkComponent?: ElementType;
  ref?: Ref<HTMLDivElement>;
}
