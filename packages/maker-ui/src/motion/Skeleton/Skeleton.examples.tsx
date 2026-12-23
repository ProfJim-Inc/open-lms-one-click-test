import type { JSX } from 'react';
import type { MakerExampleSet } from '../../examples/types';
import { RevealGroup } from '../Reveal/RevealGroup';
import { ExampleGrid } from '../shared/ExampleFrames';
import { ExampleLoading } from '../shared/ExampleLoading';
import { ExampleStatCard } from '../shared/ExampleStatCard';
import { Skeleton } from './Skeleton';
import { SkeletonPresets } from './SkeletonPresets';

const STATS = [
  { label: 'Active students', value: 1284, note: '+6% on last week' },
  { label: 'Sessions this week', value: 3610, note: '412 today' },
  { label: 'Avg. minutes', value: 18.5, note: 'per session' },
];

function StatRow(): JSX.Element {
  return (
    <ExampleGrid data-example-grid="loaded">
      <RevealGroup>
        {STATS.map((s) => (
          <ExampleStatCard key={s.label} {...s} />
        ))}
      </RevealGroup>
    </ExampleGrid>
  );
}

function StatSkeletons(): JSX.Element {
  return (
    <ExampleGrid data-example-grid="skeleton">
      {STATS.map((s) => (
        <SkeletonPresets.StatCard key={s.label} />
      ))}
    </ExampleGrid>
  );
}

/** Reads the preview's "simulate loading" switch; loaded content reveals and counts up. */
function LoadingDemo(): JSX.Element {
  return (
    <ExampleLoading label="overview stats" fallback={<StatSkeletons />}>
      <StatRow />
    </ExampleLoading>
  );
}

function Shapes(): JSX.Element {
  return (
    <ExampleGrid>
      <Skeleton variant="text" lines={3} />
      <Skeleton variant="circle" width={40} />
      <Skeleton width="100%" height={64} radius={12} />
    </ExampleGrid>
  );
}

export const skeletonExamples: MakerExampleSet = {
  group: 'Motion',
  component: 'Skeleton',
  examples: [
    { title: 'Loading region (toggle "Simulate loading")', render: () => <LoadingDemo /> },
    { title: 'Text, circle, rect', render: () => <Shapes /> },
    { title: 'Preset: stat cards', render: () => <StatSkeletons /> },
    { title: 'Preset: page header', render: () => <SkeletonPresets.PageHeader /> },
    { title: 'Preset: table rows', render: () => <SkeletonPresets.TableRows rows={4} /> },
    { title: 'Preset: bar chart', render: () => <SkeletonPresets.Chart bars={8} /> },
    { title: 'Preset: card', render: () => <SkeletonPresets.Card /> },
    { title: 'Preset: list rows', render: () => <SkeletonPresets.ListRows rows={3} /> },
  ],
};
