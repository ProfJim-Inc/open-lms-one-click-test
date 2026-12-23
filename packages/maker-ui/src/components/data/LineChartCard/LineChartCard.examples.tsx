import type { JSX } from 'react';
import { useExamplePreview } from '../../../examples/preview';
import type { MakerExampleSet } from '../../../examples/types';
import { MINUTES_BY_WEEK, MINUTES_SERIES, SESSIONS_BY_DAY } from '../shared/chartExamples.data';
import { LineChartCard } from './LineChartCard';

function Weekly(): JSX.Element {
  const { loading } = useExamplePreview();
  return (
    <LineChartCard
      title="Minutes by week"
      description="Practice and role-play minutes; week 6 has no data"
      data={MINUTES_BY_WEEK}
      xKey="week"
      xLabel="Week"
      series={MINUTES_SERIES}
      loading={loading}
    />
  );
}

export const lineChartCardExamples: MakerExampleSet = {
  group: 'Data',
  component: 'LineChartCard',
  examples: [
    { title: 'Two series with a gap', render: () => <Weekly /> },
    {
      title: 'Single series',
      render: () => (
        <LineChartCard
          title="Sessions this week"
          data={SESSIONS_BY_DAY}
          xKey="day"
          xLabel="Day"
          series={[{ key: 'sessions', label: 'Sessions' }]}
        />
      ),
    },
    {
      title: 'Loading',
      render: () => (
        <LineChartCard
          title="Minutes by week"
          data={[]}
          xKey="week"
          series={MINUTES_SERIES}
          loading
        />
      ),
    },
  ],
};
