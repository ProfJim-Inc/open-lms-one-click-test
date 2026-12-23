import type { MakerExampleSet } from '../../../examples/types';
import { CopyButton } from './CopyButton';

export const copyButtonExamples: MakerExampleSet = {
  group: 'Actions',
  component: 'CopyButton',
  examples: [
    { title: 'Secondary', render: () => <CopyButton text="Draft text" label="Copy my text" /> },
    {
      title: 'Small tertiary',
      render: () => (
        <CopyButton text="https://example.org" label="Copy link" variant="tertiary" size="sm" />
      ),
    },
  ],
};
