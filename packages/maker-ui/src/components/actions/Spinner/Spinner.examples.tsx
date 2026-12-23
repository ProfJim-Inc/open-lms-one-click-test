import type { MakerExampleSet } from '../../../examples/types';
import { Spinner } from './Spinner';

export const spinnerExamples: MakerExampleSet = {
  group: 'Actions',
  component: 'Spinner',
  examples: [
    { title: 'Standalone with label', render: () => <Spinner label="Loading people" /> },
    {
      title: 'Sizes',
      render: () => (
        <span style={{ display: 'inline-flex', gap: 12 }}>
          <Spinner size="xs" label="Loading, extra small" />
          <Spinner size="sm" label="Loading, small" />
          <Spinner size="md" label="Loading, medium" />
          <Spinner size="lg" label="Loading, large" />
        </span>
      ),
    },
    {
      title: 'Inline, decorative',
      render: () => (
        <span style={{ display: 'inline-flex', gap: 8, alignItems: 'center' }}>
          <Spinner />
          Checking code…
        </span>
      ),
    },
  ],
};
