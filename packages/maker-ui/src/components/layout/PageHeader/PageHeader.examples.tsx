import type { MakerExampleSet } from '../../../examples/types';
import { Button } from '../../actions';
import { Breadcrumbs, SegmentedTabs } from '../../navigation';
import { PageHeader } from './PageHeader';

const noop = (): void => undefined;

const TABS = [
  { value: 'learners', label: 'Learners', count: 864 },
  { value: 'teachers', label: 'Teachers', count: 38 },
  { value: 'schools', label: 'Schools', count: 9 },
];

export const pageHeaderExamples: MakerExampleSet = {
  group: 'Layout',
  component: 'PageHeader',
  examples: [
    {
      title: 'Title and description',
      render: () => (
        <PageHeader title="Overview" description="How learners are using the coach this month." />
      ),
    },
    {
      title: 'Breadcrumbs and actions',
      render: () => (
        <PageHeader
          breadcrumbs={
            <Breadcrumbs items={[{ label: 'Settings', onClick: noop }, { label: 'Themes' }]} />
          }
          title="Themes"
          description="Looks and web addresses for each school."
          actions={
            <>
              <Button variant="secondary">Preview</Button>
              <Button>New theme</Button>
            </>
          }
        />
      ),
    },
    {
      title: 'With tabs',
      render: () => (
        <PageHeader
          title="People"
          description="Everyone who can use the coach."
          actions={<Button>Invite people</Button>}
          tabs={<SegmentedTabs aria-label="People" items={TABS} defaultValue="learners" />}
        />
      ),
    },
    {
      title: 'Long title wraps',
      render: () => (
        <PageHeader
          title="Spring semester science and engineering practice review for every grade"
          description="A long title balances over two lines and the actions drop below it."
          actions={<Button variant="secondary">Export</Button>}
        />
      ),
    },
  ],
};
