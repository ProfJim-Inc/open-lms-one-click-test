import { renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { auditExampleSet } from '../../../../test/examples';
import { renderMaker } from '../../../../test/render';
import { stubResizeObserver } from '../../../../test/resizeObserver';
import { computedColour } from '../../../../test/colour';
import { makerTokens } from '../../../../theme/tokens';
import { MotionPreference } from '../../../../motion/shared/MotionPreference';
import { MakerProvider } from '../../../../theme/MakerProvider';
import { useChartCard } from '../../shared/useChartCard';
import { MINUTES_BY_WEEK, MINUTES_SERIES } from '../../shared/chartExamples.data';
import { LineChartCard } from '../LineChartCard';
import { lineChartCardExamples } from '../LineChartCard.examples';

const PROPS = { title: 'Minutes', data: MINUTES_BY_WEEK, xKey: 'week', series: MINUTES_SERIES };

const card = (extra: Partial<Parameters<typeof LineChartCard>[0]> = {}) => (
  <LineChartCard
    title="Minutes by week"
    data={MINUTES_BY_WEEK}
    xKey="week"
    xLabel="Week"
    series={MINUTES_SERIES}
    formatValue={(n) => n.toLocaleString('en-US')}
    {...extra}
  />
);

describe('LineChartCard', () => {
  beforeEach(() => stubResizeObserver(600));
  afterEach(() => vi.unstubAllGlobals());

  it('draws one line per series in Maker palette colours', () => {
    const { container } = renderMaker(card());
    const lines = container.querySelectorAll('.recharts-line-curve');
    expect(lines).toHaveLength(2);
    const strokes = [...lines].map((l) => computedColour(l.getAttribute('stroke') ?? ''));
    expect(strokes).toEqual([
      computedColour(makerTokens.teal['600']),
      computedColour(makerTokens.gold['600']),
    ]);
  });

  it('lists every point in the data table, unknowns as a dash', () => {
    renderMaker(card());
    expect(screen.getByRole('columnheader', { name: 'Practice' })).toBeInTheDocument();
    expect(screen.getByRole('row', { name: /W1/ })).toHaveTextContent('1,820');
    expect(screen.getByRole('row', { name: /W6/ })).toHaveTextContent('—');
  });

  it('has no ticks between whole numbers when the values are counts', () => {
    const data = [
      { week: 'W1', practice: 0, roleplay: 1 },
      { week: 'W2', practice: 3, roleplay: 2 },
    ];
    const ticksOf = (wholeNumbers: boolean) => {
      const { container, unmount } = renderMaker(card({ data, wholeNumbers, formatValue: String }));
      const ticks = [
        ...container.querySelectorAll('.recharts-yAxis .recharts-cartesian-axis-tick'),
      ];
      const values = ticks.map((tick) => Number(tick.textContent));
      unmount();
      return values;
    };
    expect(ticksOf(false).every(Number.isInteger)).toBe(false);
    expect(ticksOf(true).length).toBeGreaterThan(1);
    expect(ticksOf(true).every(Number.isInteger)).toBe(true);
  });

  it('shows the legend for two series', () => {
    renderMaker(card());
    expect(screen.getAllByText('Role-play').length).toBeGreaterThan(0);
  });

  it.each([
    { reduced: false, animate: true },
    { reduced: true, animate: false },
  ])('animates unless motion is reduced (reduced: $reduced)', ({ reduced, animate }) => {
    const { result } = renderHook(() => useChartCard(PROPS), {
      wrapper: ({ children }) => (
        <MakerProvider>
          <MotionPreference reducedMotion={reduced}>{children}</MotionPreference>
        </MakerProvider>
      ),
    });
    expect(result.current.animate).toBe(animate);
  });

  it('shows the empty state when every value is unknown', () => {
    renderMaker(card({ data: [{ week: 'W1', practice: null, roleplay: null }] }));
    expect(screen.getByText('No data for this range')).toBeInTheDocument();
  });

  it('examples sit in the Data group with no serious axe violations', async () => {
    expect(lineChartCardExamples.group).toBe('Data');
    expect(await auditExampleSet(lineChartCardExamples)).toEqual([]);
  });
});

describe('LineChartCard labels', () => {
  beforeEach(() => stubResizeObserver(600));
  afterEach(() => vi.unstubAllGlobals());

  it('passes labels through to the frame', () => {
    renderMaker(card({ labels: { showData: 'Ver datos' } }));
    expect(screen.getByRole('button', { name: 'Ver datos' })).toBeInTheDocument();
  });
});
