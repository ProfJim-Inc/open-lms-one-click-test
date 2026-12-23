import { styled } from '@mui/material/styles';
import type { MakerExampleSet } from '../../../examples/types';
import { SectionCard } from '../SectionCard';
import { PageGrid } from './PageGrid';

const Tile = styled('li')(({ theme }) => ({
  ...theme.typography.label,
  padding: theme.maker.space.lg,
  background: theme.maker.surface.card,
  border: `1px solid ${theme.maker.border.default}`,
  borderRadius: theme.maker.corner.container,
  color: theme.maker.text.secondary,
}));

const STATS = ['Active learners', 'Sessions', 'Minutes practised', 'Need review'];

export const pageGridExamples: MakerExampleSet = {
  group: 'Layout',
  component: 'PageGrid',
  examples: [
    {
      title: 'Stat row (4, then 2)',
      render: () => (
        <PageGrid kind="stats" as="ul" aria-label="This month">
          {STATS.map((label) => (
            <Tile key={label}>{label}</Tile>
          ))}
        </PageGrid>
      ),
    },
    {
      title: 'Split (wide and narrow)',
      render: () => (
        <PageGrid kind="split">
          <SectionCard title="Sessions per day" description="Weekends are quieter." />
          <SectionCard title="Needs your attention" />
        </PageGrid>
      ),
    },
    {
      title: 'Page stack',
      render: () => (
        <PageGrid>
          <SectionCard title="Branding" />
          <SectionCard title="Web addresses" />
        </PageGrid>
      ),
    },
  ],
};
