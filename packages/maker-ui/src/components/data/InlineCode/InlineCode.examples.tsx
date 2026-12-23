import type { MakerExampleSet } from '../../../examples/types';
import { InlineCode } from './InlineCode';

export const inlineCodeExamples: MakerExampleSet = {
  group: 'Data',
  component: 'InlineCode',
  examples: [
    {
      title: 'Under a name (sm)',
      render: () => (
        <div style={{ display: 'grid', gap: 2 }}>
          <span>Welcome back</span>
          <InlineCode>welcomeBackMessage</InlineCode>
        </div>
      ),
    },
    {
      title: 'Beside a heading (md)',
      render: () => (
        <div style={{ display: 'flex', gap: 8, alignItems: 'baseline' }}>
          <strong>Live coach</strong>
          <InlineCode size="md">liveSessionsEnabled</InlineCode>
        </div>
      ),
    },
    {
      title: 'A long key wraps instead of overflowing',
      render: () => (
        <div style={{ width: 140 }}>
          <InlineCode>assistantContextRetrievalForLearners</InlineCode>
        </div>
      ),
    },
  ],
};
