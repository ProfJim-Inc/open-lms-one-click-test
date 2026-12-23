import { useMemo } from 'react';
import type { JSX } from 'react';
import { motionDurations } from '../motion.tokens';
import { useMotionReduced } from '../shared/MotionPreference';
import { visuallyHidden } from '../shared/visuallyHidden';
import { CountUpRoot } from './CountUp.styles';
import type { CountUpProps } from './CountUp.types';
import { useCountUp } from './useCountUp';

/**
 * Counts a number up to `value` with easeOutCubic. The moving digits are hidden from
 * assistive tech; the final, formatted value is always exposed.
 */
export function CountUp({
  value,
  from = 0,
  duration = motionDurations.emphasised,
  locale,
  format,
  formatValue,
  className,
}: CountUpProps): JSX.Element {
  const reduced = useMotionReduced();
  const current = useCountUp({ value, from, duration, reduced });
  const intl = useMemo(() => new Intl.NumberFormat(locale, format), [locale, format]);
  const text = formatValue ?? ((n: number) => intl.format(n));
  return (
    <CountUpRoot className={className}>
      <span aria-hidden="true" aria-live="off" data-testid="maker-count-up-visual">
        {text(current)}
      </span>
      <span role="status" aria-atomic="true" style={visuallyHidden}>
        {text(value)}
      </span>
    </CountUpRoot>
  );
}
