import type { JSX } from 'react';
import { useExamplePreview } from '../../../examples/preview';
import type { MakerExampleSet } from '../../../examples/types';
import {
  MINUTES_BY_WEEK,
  MINUTES_SERIES,
  SESSIONS_BY_DAY,
  SESSIONS_BY_DAY_30,
  WEEKLY_TICKS,
} from '../shared/chartExamples.data';
import { BarChartCard } from './BarChartCard';

const SESSIONS = [{ key: 'sessions', label: 'Sessions' }];

function Weekly(): JSX.Element {
  const { loading } = useExamplePreview();
  return (
    <BarChartCard
      title="Sessions this week"
      description="From 81 on Sunday to 224 today"
      data={SESSIONS_BY_DAY}
      xKey="day"
      xLabel="Day"
      series={SESSIONS}
      highlightX="Today"
      loading={loading}
    />
  );
}

export const barChartCardExamples: MakerExampleSet = {
  group: 'Data',
  component: 'BarChartCard',
  examples: [
    { title: 'Single series with today highlighted', render: () => <Weekly /> },
    {
      title: 'Thirty days, labelled weekly back from today',
      render: () => (
        <BarChartCard
          title="Sessions, last 30 days"
          data={SESSIONS_BY_DAY_30}
          xKey="day"
          xLabel="Day"
          series={SESSIONS}
          highlightX="Today"
          xTicks={WEEKLY_TICKS}
        />
      ),
    },
    {
      title: 'Grouped series',
      render: () => (
        <BarChartCard
          title="Minutes by week"
          data={MINUTES_BY_WEEK}
          xKey="week"
          xLabel="Week"
          series={MINUTES_SERIES}
        />
      ),
    },
    {
      title: 'Stacked',
      render: () => (
        <BarChartCard
          title="Minutes by week"
          data={MINUTES_BY_WEEK}
          xKey="week"
          xLabel="Week"
          series={MINUTES_SERIES}
          stacked
        />
      ),
    },
    {
      title: 'Empty',
      render: () => (
        <BarChartCard title="Sessions this week" data={[]} xKey="day" series={SESSIONS} />
      ),
    },
  ],
};
