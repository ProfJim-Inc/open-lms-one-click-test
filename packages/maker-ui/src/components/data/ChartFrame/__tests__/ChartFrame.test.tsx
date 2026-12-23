import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { auditExampleSet } from '../../../../test/examples';
import { renderMaker } from '../../../../test/render';
import { ChartFrame } from '../ChartFrame';
import { chartFrameExamples } from '../ChartFrame.examples';

const TABLE = {
  headers: ['Day', 'Sessions'],
  rows: [
    ['Mon', '120'],
    ['Tue', '98'],
  ],
};
const LEGEND = [
  { key: 'a', label: 'Practice', color: 'teal' },
  { key: 'b', label: 'Role-play', color: 'gold' },
];

function renderFrame(props: Partial<Parameters<typeof ChartFrame>[0]> = {}) {
  return renderMaker(
    <ChartFrame title="Sessions this week" table={TABLE} {...props}>
      <svg data-testid="plot" />
    </ChartFrame>,
  );
}

describe('ChartFrame', () => {
  it('is a region named by its title, with the description', () => {
    renderFrame({ description: 'From 81 to 224' });
    expect(screen.getByRole('region', { name: 'Sessions this week' })).toBeInTheDocument();
    expect(screen.getByText('From 81 to 224')).toBeInTheDocument();
  });

  it('hides the plot from assistive tech and keeps the data table readable', () => {
    renderFrame();
    expect(screen.getByTestId('plot').closest('[aria-hidden="true"]')).not.toBeNull();
    const table = screen.getByRole('table', { name: 'Sessions this week' });
    expect(screen.getByRole('rowheader', { name: 'Mon' })).toBeInTheDocument();
    expect(table).toHaveTextContent('120');
  });

  it('swaps the plot for the visible table with Show data', async () => {
    const { container } = renderFrame();
    const toggle = screen.getByRole('button', { name: 'Show data' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(toggle);
    expect(screen.getByRole('button', { name: 'Show chart' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(screen.queryByTestId('plot')).toBeNull();
    expect(container.querySelector('[data-visible="true"]')).not.toBeNull();
  });

  it('shows a legend only for several series', () => {
    const { container, rerender } = renderFrame({ legend: [LEGEND[0]!] });
    expect(container.querySelector('[data-chart-legend]')).toBeNull();
    rerender(
      <ChartFrame title="Sessions this week" table={TABLE} legend={LEGEND}>
        <svg />
      </ChartFrame>,
    );
    expect(screen.getByText('Practice')).toBeInTheDocument();
    expect(screen.getByText('Role-play')).toBeInTheDocument();
  });

  it('shows the empty state instead of the plot and drops the table toggle', () => {
    renderFrame({ empty: true, emptyState: <p>No sessions in this range</p> });
    expect(screen.getByText('No sessions in this range')).toBeInTheDocument();
    expect(screen.queryByTestId('plot')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Show data' })).toBeNull();
  });

  it('falls back to a default empty message', () => {
    renderFrame({ empty: true });
    expect(screen.getByText('No data for this range')).toBeInTheDocument();
  });

  it('renders header actions', () => {
    renderFrame({ actions: <button type="button">Last 7 days</button> });
    expect(screen.getByRole('button', { name: 'Last 7 days' })).toBeInTheDocument();
  });

  describe('loading', () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    it('announces loading and shows the chart skeleton', () => {
      const { container } = renderFrame({ loading: true });
      expect(screen.getByText('Loading Sessions this week')).toHaveAttribute('role', 'status');
      act(() => vi.advanceTimersByTime(400));
      expect(container.querySelectorAll('[data-skeleton-bar]').length).toBeGreaterThan(0);
      expect(screen.queryByTestId('plot')).toBeNull();
    });

    it("keeps the card's frame and plot height, so the page does not jump when data lands", () => {
      const { container } = renderFrame({
        loading: true,
        height: 300,
        description: 'Last 30 days',
      });
      const plot = container.querySelector<HTMLElement>('[data-chart-skeleton-plot]');
      expect(plot?.style.height).toBe('300px');
      expect(plot?.closest('[data-chart-frame]')).not.toBeNull();
      expect(container.querySelectorAll('[data-chart-skeleton-heading] > *')).toHaveLength(2);
    });
  });

  it('examples sit in the Data group with no serious axe violations', async () => {
    expect(chartFrameExamples.group).toBe('Data');
    expect(await auditExampleSet(chartFrameExamples)).toEqual([]);
  });
});

describe('ChartFrame labels', () => {
  it('renders translated Show data and Show chart', async () => {
    renderFrame({ labels: { showData: 'Ver datos', showChart: 'Ver gráfico' } });
    await userEvent.click(screen.getByRole('button', { name: 'Ver datos' }));
    expect(screen.getByRole('button', { name: 'Ver gráfico' })).toBeInTheDocument();
  });

  it('keeps the English default for a missing key', () => {
    renderFrame({ labels: { showChart: 'Ver gráfico' } });
    expect(screen.getByRole('button', { name: 'Show data' })).toBeInTheDocument();
  });
});
