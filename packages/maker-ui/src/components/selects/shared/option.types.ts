/** One choice in a Maker select. */
export interface SelectOption {
  value: string;
  label: string;
  /** Second line under the label. */
  description?: string;
  /** A picture before the text (e.g. an avatar), 40px square as in v15's rich picker. */
  image?: string;
  disabled?: boolean;
}

/** Trigger heights: xs 32 (pager), sm 40, md 44 (Maker input, default), lg 48. */
export type SelectSize = 'xs' | 'sm' | 'md' | 'lg';
