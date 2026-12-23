import { act, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderMaker } from '../../__tests__/helpers/render';
import { stubReducedMotion } from '../../__tests__/helpers/matchMedia';
import { motionDurations } from '../../motion.tokens';
import { CountUp } from '../CountUp';
import { easeOutCubic } from '../useCountUp';

const FAKED = [
  'requestAnimationFrame',
  'cancelAnimationFrame',
  'performance',
  'setTimeout',
] as const;

beforeEach(() => vi.useFakeTimers({ toFake: [...FAKED] }));
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const shown = (): string => screen.getByTestId('maker-count-up-visual').textContent ?? '';
const advance = (ms: number): void => act(() => void vi.advanceTimersByTime(ms));

describe('CountUp', () => {
  it('starts at 0 and lands on the value after the emphasised duration', () => {
    renderMaker(<CountUp value={12345} locale="en-US" />);
    expect(shown()).toBe('0');
    advance(motionDurations.emphasised / 2);
    expect(Number(shown().replace(/,/g, ''))).toBeGreaterThan(6000);
    advance(motionDurations.emphasised);
    expect(shown()).toBe('12,345');
  });

  it('starts from a custom value', () => {
    renderMaker(<CountUp value={10} from={5} />);
    expect(shown()).toBe('5');
  });

  it('formats with the locale and options', () => {
    renderMaker(<CountUp value={0.42} locale="de-DE" format={{ style: 'percent' }} />);
    advance(motionDurations.emphasised + 50);
    expect(shown()).toBe(new Intl.NumberFormat('de-DE', { style: 'percent' }).format(0.42));
  });

  it('formats every frame with formatValue instead of locale and format', () => {
    const tiny = (n: number) => (n > 0 && n < 0.005 ? '<$0.01' : `$${n.toFixed(2)}`);
    const percent: Intl.NumberFormatOptions = { style: 'percent' };
    renderMaker(<CountUp value={0.003} locale="de-DE" format={percent} formatValue={tiny} />);
    expect(shown()).toBe('$0.00');
    advance(motionDurations.emphasised + 50);
    expect(shown()).toBe('<$0.01');
    expect(screen.getByRole('status')).toHaveTextContent('<$0.01');
  });

  it('keeps the value precision while counting', () => {
    renderMaker(<CountUp value={3.5} locale="en-US" />);
    advance(motionDurations.emphasised + 50);
    expect(shown()).toBe('3.5');
  });

  it('exposes only the final value to assistive tech', () => {
    renderMaker(<CountUp value={1200} locale="en-US" />);
    const visual = screen.getByTestId('maker-count-up-visual');
    expect(visual).toHaveAttribute('aria-hidden', 'true');
    expect(visual).toHaveAttribute('aria-live', 'off');
    expect(screen.getByText('1,200')).not.toHaveAttribute('aria-hidden');
  });

  it('renders the final value at once under reduced motion', () => {
    stubReducedMotion(true);
    renderMaker(<CountUp value={987} />);
    expect(shown()).toBe('987');
  });

  it('eases out cubically', () => {
    expect(easeOutCubic(0)).toBe(0);
    expect(easeOutCubic(1)).toBe(1);
    expect(easeOutCubic(0.5)).toBeCloseTo(0.875);
  });
});

describe('CountUp accessibility and precision', () => {
  it('announces the final value in an atomic status region', () => {
    renderMaker(<CountUp value={42} />);
    const status = screen.getByRole('status');
    expect(status).toHaveAttribute('aria-atomic', 'true');
    expect(status).toHaveTextContent('42');
  });

  it('lands on the exact target for high-precision values', () => {
    renderMaker(
      <CountUp value={0.12345678} format={{ maximumFractionDigits: 8 }} locale="en-US" />,
    );
    advance(motionDurations.emphasised * 2);
    expect(shown()).toBe('0.12345678');
  });

  it('lands on the exact target for scientific-notation values', () => {
    const format = { maximumSignificantDigits: 3 };
    renderMaker(<CountUp value={1.23e-7} format={format} locale="en-US" />);
    advance(motionDurations.emphasised * 2);
    expect(shown()).toBe(new Intl.NumberFormat('en-US', format).format(1.23e-7));
  });
});
