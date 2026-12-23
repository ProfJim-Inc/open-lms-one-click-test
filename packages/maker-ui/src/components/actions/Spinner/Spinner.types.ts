export type SpinnerSize = 'xs' | 'sm' | 'md' | 'lg';

export interface SpinnerProps {
  /** Ring size from `iconSize`: xs 16, sm 18, md 20, lg 24. Defaults to xs. */
  size?: SpinnerSize;
  /** When set, the spinner is a `role="status"` region announcing this text; omit it inside a labelled control. */
  label?: string;
  className?: string;
}
