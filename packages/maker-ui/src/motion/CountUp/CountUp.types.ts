export interface CountUpProps {
  /** The number to land on. */
  value: number;
  /** Where counting starts on mount. Default 0. */
  from?: number;
  /** Animation length in ms; defaults to the emphasised duration. */
  duration?: number;
  /** BCP 47 locale for Intl.NumberFormat; defaults to the runtime locale. */
  locale?: string;
  /** Intl.NumberFormat options (percent, currency, compact …). */
  format?: Intl.NumberFormatOptions;
  /** Formats each frame instead of `locale` and `format`, e.g. "<$0.01" for a tiny amount. */
  formatValue?: (value: number) => string;
  className?: string;
}
