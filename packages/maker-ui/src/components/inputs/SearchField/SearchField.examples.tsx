import type { MakerExampleSet } from '../../../examples/types';
import { SearchField } from './SearchField';

export const searchFieldExamples: MakerExampleSet = {
  group: 'Inputs',
  component: 'SearchField',
  examples: [
    {
      title: 'Empty',
      render: () => <SearchField aria-label="Search people" placeholder="Search people" />,
    },
    {
      title: 'With text and clear button',
      render: () => <SearchField aria-label="Search people" defaultValue="Rivera" />,
    },
    {
      title: 'Debounced',
      render: () => (
        <SearchField aria-label="Search sessions" placeholder="Search sessions" debounceMs={250} />
      ),
    },
    {
      title: 'Sizes',
      render: () => (
        <div style={{ display: 'grid', gap: 12, maxWidth: 320 }}>
          <SearchField aria-label="Search, small" size="sm" />
          <SearchField aria-label="Search, medium" size="md" />
          <SearchField aria-label="Search, large" size="lg" />
        </div>
      ),
    },
    {
      title: 'Disabled',
      render: () => <SearchField aria-label="Search people" disabled defaultValue="Rivera" />,
    },
  ],
};
