import type { JSX } from 'react';
import { screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { computedColour } from '../../../../test/colour';
import { auditExampleSet } from '../../../../test/examples';
import { renderMaker } from '../../../../test/render';
import { stubResizeObserver } from '../../../../test/resizeObserver';
import { makerTokens } from '../../../../theme/tokens';
import { MotionPreference } from '../../../../motion/shared/MotionPreference';
import {
  MINUTES_BY_WEEK,
  MINUTES_SERIES,
  SESSIONS_BY_DAY,
  SESSIONS_BY_DAY_30,
  WEEKLY_TICKS,
} from '../../shared/chartExamples.data';
import { BarChartCard } from '../BarChartCard';
import { barChartCardExamples } from '../BarChartCard.examples';

const SESSIONS = [{ key: 'sessions', label: 'Sessions' }];

// Reduced motion draws final bars at once; animated bars start at height 0.
const still = (ui: JSX.Element) => <MotionPreference reducedMotion>{ui}</MotionPreference>;

const fills = (container: HTMLElement) =>
  [...container.querySelectorAll('.recharts-bar-rectangle path')].map((p) =>
    computedColour(p.getAttribute('fill') ?? ''),
  );

describe('BarChartCard', () => {
  beforeEach(() => stubResizeObserver(700));
  afterEach(() => vi.unstubAllGlobals());

  it('draws a bar per day in teal 600 and today in teal 300', () => {
    const { container } = renderMaker(
      still(
        <BarChartCard
          title="Sessions this week"
          data={SESSIONS_BY_DAY}
          xKey="day"
          series={SESSIONS}
          highlightX="Today"
        />,
      ),
    );
    const drawn = fills(container);
    expect(drawn).toHaveLength(7);
    expect(drawn.slice(0, 6).every((f) => f === computedColour(makerTokens.teal['600']))).toBe(
      true,
    );
    expect(drawn[6]).toBe(computedColour(makerTokens.teal['300']));
  });

  it('groups two series in two palette colours', () => {
    const { container } = renderMaker(
      still(
        <BarChartCard title="Minutes" data={MINUTES_BY_WEEK} xKey="week" series={MINUTES_SERIES} />,
      ),
    );
    expect(new Set(fills(container))).toEqual(
      new Set([computedColour(makerTokens.teal['600']), computedColour(makerTokens.gold['600'])]),
    );
  });

  it('keeps the data in an accessible table', () => {
    renderMaker(
      <BarChartCard
        title="Sessions this week"
        data={SESSIONS_BY_DAY}
        xKey="day"
        xLabel="Day"
        series={SESSIONS}
      />,
    );
    expect(screen.getByRole('table', { name: 'Sessions this week' })).toBeInTheDocument();
    expect(screen.getByRole('row', { name: /Today/ })).toHaveTextContent('224');
  });

  it('shows the empty state without rows', () => {
    renderMaker(<BarChartCard title="Sessions this week" data={[]} xKey="day" series={SESSIONS} />);
    expect(screen.getByText('No data for this range')).toBeInTheDocument();
  });

  it('examples sit in the Data group with no serious axe violations', async () => {
    expect(barChartCardExamples.group).toBe('Data');
    expect(await auditExampleSet(barChartCardExamples)).toEqual([]);
  });
});

const ticks = (container: HTMLElement, axis: 'x' | 'y') =>
  [...container.querySelectorAll(`.recharts-${axis}Axis .recharts-cartesian-axis-tick-value`)].map(
    (tick) => tick.textContent,
  );

describe('BarChartCard axes', () => {
  beforeEach(() => stubResizeObserver(700));
  afterEach(() => vi.unstubAllGlobals());

  it('labels only the x values in xTicks, every 7th day back from today', () => {
    const { container } = renderMaker(
      still(
        <BarChartCard
          title="Sessions, last 30 days"
          data={SESSIONS_BY_DAY_30}
          xKey="day"
          series={SESSIONS}
          xTicks={WEEKLY_TICKS}
        />,
      ),
    );
    expect(WEEKLY_TICKS).toEqual(['7 Nov', '14 Nov', '21 Nov', '28 Nov', 'Today']);
    expect(ticks(container, 'x')).toEqual(WEEKLY_TICKS);
  });

  it('formats value-axis ticks with formatAxisValue, the table with formatValue', () => {
    const { container } = renderMaker(
      still(
        <BarChartCard
          title="Sessions this week"
          data={SESSIONS_BY_DAY}
          xKey="day"
          series={SESSIONS}
          formatValue={(value) => `${value} sessions`}
          formatAxisValue={(value) => `${value}/day`}
        />,
      ),
    );
    expect(ticks(container, 'y').every((text) => text?.endsWith('/day'))).toBe(true);
    expect(screen.getByRole('row', { name: /Today/ })).toHaveTextContent('224 sessions');
  });

  it('formats axis ticks with formatValue by default', () => {
    const { container } = renderMaker(
      still(
        <BarChartCard
          title="Sessions this week"
          data={SESSIONS_BY_DAY}
          xKey="day"
          series={SESSIONS}
          formatValue={(value) => `${value} sessions`}
        />,
      ),
    );
    expect(ticks(container, 'y').every((text) => text?.endsWith(' sessions'))).toBe(true);
  });
});

describe('BarChartCard labels', () => {
  beforeEach(() => stubResizeObserver(700));
  afterEach(() => vi.unstubAllGlobals());

  it('passes labels through to the frame', () => {
    renderMaker(
      <BarChartCard
        title="Sesiones"
        data={SESSIONS_BY_DAY}
        xKey="day"
        series={SESSIONS}
        labels={{ showData: 'Ver datos' }}
      />,
    );
    expect(screen.getByRole('button', { name: 'Ver datos' })).toBeInTheDocument();
  });
});
