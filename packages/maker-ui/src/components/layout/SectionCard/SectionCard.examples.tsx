import type { MakerExampleSet } from '../../../examples/types';
import { Button } from '../../actions';
import { Switch } from '../../inputs';
import { SectionCard } from './SectionCard';

export const sectionCardExamples: MakerExampleSet = {
  group: 'Layout',
  component: 'SectionCard',
  examples: [
    {
      title: 'Settings section',
      render: () => (
        <SectionCard
          title="Languages"
          description="Learners can switch language during a session. English is always on."
          actions={
            <Button variant="secondary" size="sm">
              Edit
            </Button>
          }
        >
          <Switch label="Spanish" defaultChecked />
        </SectionCard>
      ),
    },
    {
      title: 'Title only',
      render: () => <SectionCard title="Billing contact" description="Who gets invoices." />,
    },
    {
      title: 'Danger zone',
      render: () => (
        <SectionCard
          tone="danger"
          title="Delete this theme"
          description="Schools using it go back to the default look. This can't be undone."
          actions={
            <Button variant="danger" size="sm">
              Delete theme
            </Button>
          }
        />
      ),
    },
  ],
};
