import type { MakerExampleSet } from '../../../examples/types';
import { Button } from '../../actions/Button';
import { EmptyState } from './EmptyState';
import { InboxIcon, SearchIcon } from '../../../icons';

export const emptyStateExamples: MakerExampleSet = {
  group: 'Data',
  component: 'EmptyState',
  examples: [
    {
      title: 'No results',
      render: () => (
        <EmptyState
          icon={<SearchIcon />}
          title="No matches"
          body="Try a different search or clear the filters."
          action={
            <Button variant="secondary" size="sm">
              Clear search and filters
            </Button>
          }
        />
      ),
    },
    {
      title: 'Nothing yet',
      render: () => (
        <EmptyState
          icon={<InboxIcon />}
          title="Nothing to review"
          body="Flagged sessions show up here."
        />
      ),
    },
    { title: 'Title only', render: () => <EmptyState title="No data for this range" /> },
  ],
};
