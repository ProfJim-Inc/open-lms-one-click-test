import { useTheme } from '@mui/material/styles';
import type { JSX } from 'react';
import type { MakerExampleSet } from '../../../examples/types';
import { EmptyState } from '../EmptyState';
import { SESSIONS_BY_DAY } from '../shared/chartExamples.data';
import { ChartFrame } from './ChartFrame';
import { chartTable } from './chartModel';
import { InboxIcon } from '../../../icons';

const SERIES = [{ key: 'sessions', label: 'Sessions' }];
const TABLE = chartTable({ data: SESSIONS_BY_DAY, xKey: 'day', xLabel: 'Day', series: SERIES });

// Any drawing can sit in the frame; this one is plain SVG bars.
function PlainBars(): JSX.Element {
  const theme = useTheme();
  const values = SESSIONS_BY_DAY.map((d) => Number(d.sessions));
  const max = Math.max(...values);
  return (
    <svg viewBox="0 0 700 240" width="100%" height="100%" preserveAspectRatio="none">
      {values.map((v, i) => (
        <rect
          key={i}
          x={i * 100 + 26}
          width={48}
          y={240 - (v / max) * 220}
          height={(v / max) * 220}
          rx={6}
          fill={theme.maker.scale.teal['600']}
        />
      ))}
    </svg>
  );
}

export const chartFrameExamples: MakerExampleSet = {
  group: 'Data',
  component: 'ChartFrame',
  examples: [
    {
      title: 'Custom plot with data-table view',
      render: () => (
        <ChartFrame
          title="Sessions this week"
          description="Plain SVG inside the frame"
          table={TABLE}
        >
          <PlainBars />
        </ChartFrame>
      ),
    },
    {
      title: 'Empty',
      render: () => (
        <ChartFrame
          title="Sessions this week"
          table={{ headers: [], rows: [] }}
          empty
          emptyState={<EmptyState icon={<InboxIcon />} title="No sessions in this range" />}
        />
      ),
    },
    {
      title: 'Loading',
      render: () => <ChartFrame title="Sessions this week" table={TABLE} loading />,
    },
  ],
};
