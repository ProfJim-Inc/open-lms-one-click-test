import { useTheme } from '@mui/material/styles';
import type { JSX } from 'react';
import { useExamplePreview } from '../../../examples/preview';
import type { MakerExampleSet } from '../../../examples/types';
import { RevealGroup } from '../../../motion/Reveal';
import { StatCard } from './StatCard';
import type { StatCardProps } from './StatCard.types';
import { ArrowUpIcon, CheckIcon, ErrorIcon, FileIcon } from '../../../icons';

const grid = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
  gap: 16,
} as const;

const pct: Intl.NumberFormatOptions = { style: 'percent', maximumFractionDigits: 1 };
const SPARK = [12, 18, 15, 22, 19, 26, 31];

// A plain SVG sparkline; apps can drop in any small chart.
function ExampleSparkline(): JSX.Element {
  const theme = useTheme();
  const max = Math.max(...SPARK);
  const points = SPARK.map((v, i) => `${(i / (SPARK.length - 1)) * 96},${30 - (v / max) * 28}`);
  return (
    <svg viewBox="0 0 96 32" preserveAspectRatio="none" aria-hidden="true">
      <polyline
        points={points.join(' ')}
        fill="none"
        stroke={theme.maker.border.selected}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

const LAST_WEEK = 'on last week';

const DASHBOARD: readonly StatCardProps[] = [
  {
    label: 'Active students',
    value: 1284,
    icon: <CheckIcon />,
    delta: { value: 0.06, format: pct, period: LAST_WEEK },
  },
  {
    label: 'Sessions this week',
    value: 3610,
    icon: <ArrowUpIcon />,
    iconTone: 'success',
    note: '412 today',
  },
  {
    label: 'Avg. minutes',
    value: 18.5,
    unit: 'min',
    icon: <FileIcon />,
    iconTone: 'lilac',
    delta: { value: 0, period: LAST_WEEK },
  },
  {
    label: 'Flagged sessions',
    value: 9,
    icon: <ErrorIcon />,
    iconTone: 'warning',
    delta: { value: 4, goodDirection: 'down', period: LAST_WEEK },
  },
];

function Dashboard(): JSX.Element {
  const { loading } = useExamplePreview();
  return (
    <div style={grid}>
      <RevealGroup>
        {DASHBOARD.map((stat) => (
          <StatCard key={stat.label} {...stat} locale="en-US" loading={loading} />
        ))}
      </RevealGroup>
    </div>
  );
}

export const statCardExamples: MakerExampleSet = {
  group: 'Data',
  component: 'StatCard',
  examples: [
    { title: 'Dashboard row', render: () => <Dashboard /> },
    {
      title: 'With a sparkline',
      render: () => (
        <div style={grid}>
          <StatCard
            label="Weekly sessions"
            value={3610}
            locale="en-US"
            delta={{ value: 0.12, format: pct, period: LAST_WEEK }}
            sparkline={<ExampleSparkline />}
          />
        </div>
      ),
    },
    {
      title: 'Unknown value',
      render: () => (
        <div style={grid}>
          <StatCard label="Avg. minutes" value={null} note="Not enough sessions yet" />
        </div>
      ),
    },
    {
      title: 'Linked',
      render: () => (
        <div style={grid}>
          <StatCard
            label="Needs review"
            value={6}
            note="sessions with a safety signal"
            href="#sessions"
          />
        </div>
      ),
    },
    {
      title: 'Loading',
      render: () => (
        <div style={grid}>
          <StatCard label="Active students" value={null} loading />
        </div>
      ),
    },
  ],
};
