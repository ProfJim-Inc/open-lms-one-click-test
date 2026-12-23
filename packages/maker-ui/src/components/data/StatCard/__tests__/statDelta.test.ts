import { describe, expect, it } from 'vitest';
import { deltaView } from '../statDelta';
import type { StatDeltaInput, StatDeltaView } from '../statDelta';

const pct: Intl.NumberFormatOptions = { style: 'percent', maximumFractionDigits: 1 };

const CASES: readonly { name: string; input: StatDeltaInput; want: StatDeltaView }[] = [
  {
    name: 'a rise is good by default',
    input: { value: 0.06, format: pct, period: 'on last week' },
    want: { direction: 'up', tone: 'positive', text: '+6%', srText: 'Up 6% on last week' },
  },
  {
    name: 'a fall is bad by default',
    input: { value: -0.12, format: pct, period: 'on last week' },
    want: { direction: 'down', tone: 'negative', text: '-12%', srText: 'Down 12% on last week' },
  },
  {
    name: 'zero is flat and neutral',
    input: { value: 0, format: pct },
    want: { direction: 'flat', tone: 'neutral', text: '0%', srText: 'No change' },
  },
  {
    name: 'a rise is bad when down is good',
    input: { value: 4, goodDirection: 'down', period: 'since Monday' },
    want: { direction: 'up', tone: 'negative', text: '+4', srText: 'Up 4 since Monday' },
  },
  {
    name: 'a fall is good when down is good',
    input: { value: -3, goodDirection: 'down' },
    want: { direction: 'down', tone: 'positive', text: '-3', srText: 'Down 3' },
  },
  {
    name: 'fractions keep one decimal by default',
    input: { value: 1.26 },
    want: { direction: 'up', tone: 'positive', text: '+1.3', srText: 'Up 1.3' },
  },
  {
    name: 'a value that rounds to zero is flat',
    input: { value: 0.0001, format: pct },
    want: { direction: 'flat', tone: 'neutral', text: '0%', srText: 'No change' },
  },
  {
    name: 'neutral tone when no direction is good',
    input: { value: 5, goodDirection: 'none' },
    want: { direction: 'up', tone: 'neutral', text: '+5', srText: 'Up 5' },
  },
];

describe('deltaView', () => {
  it.each(CASES)('$name', ({ input, want }) => {
    expect(deltaView({ locale: 'en-US', ...input })).toEqual(want);
  });

  it('uses custom words for assistive tech', () => {
    const words = { up: 'Hoch', down: 'Runter', flat: 'Gleich' };
    expect(deltaView({ value: 2, locale: 'en-US', words }).srText).toBe('Hoch 2');
  });
});
