import type { MakerExampleSet } from '../../../examples/types';
import { Switch } from './Switch';

export const switchExamples: MakerExampleSet = {
  group: 'Inputs',
  component: 'Switch',
  examples: [
    { title: 'Off', render: () => <Switch label="Weekly digest" /> },
    { title: 'On', render: () => <Switch label="Weekly digest" defaultChecked /> },
    {
      title: 'With description',
      render: () => (
        <Switch label="Session summaries" description="Email teachers after each session." />
      ),
    },
    {
      title: 'Disabled',
      render: () => (
        <div style={{ display: 'grid', gap: 12 }}>
          <Switch label="English" defaultChecked disabled />
          <Switch label="Hindi" disabled description="Coming soon" />
        </div>
      ),
    },
  ],
};
