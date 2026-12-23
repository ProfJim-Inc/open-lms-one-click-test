import Typography from '@mui/material/Typography';
import type { MakerExampleSet } from '../../../examples/types';
import { RowList } from '../../data';
import { PanelCard } from './PanelCard';

const ACTIVITY = [
  { key: 'a', title: 'Priya R. finished Pricing certification', value: '12 min ago' },
  { key: 'b', title: 'Dev M. started Renewal call practice', value: '40 min ago' },
  { key: 'c', title: 'Anna K. was assigned Data privacy 2027', value: '1 h ago' },
];

export const panelCardExamples: MakerExampleSet = {
  group: 'Layout',
  component: 'PanelCard',
  examples: [
    {
      title: 'Activity panel',
      render: () => (
        <PanelCard innerSx={{ p: 6, gap: 2 }}>
          <Typography variant="cardTitle" component="h2">
            Recent activity
          </Typography>
          <RowList aria-label="Recent activity" items={ACTIVITY} />
        </PanelCard>
      ),
    },
    {
      title: 'Plain panel',
      render: () => (
        <PanelCard innerSx={{ p: 6 }}>
          <Typography variant="body">Anything that sits on the page background.</Typography>
        </PanelCard>
      ),
    },
  ],
};
