import type { MakerExampleSet } from '../../../examples/types';
import { TextArea } from './TextArea';

const PROMPT =
  'Summarise the learning session in two short takeaways.\n\nTranscript: {{TRANSCRIPT}}';

const ADDRESSES = Array.from({ length: 12 }, (_, at) => `person${at + 1}@example.org`).join('\n');

export const textAreaExamples: MakerExampleSet = {
  group: 'Inputs',
  component: 'TextArea',
  examples: [
    { title: 'Label', render: () => <TextArea label="Prompt" defaultValue={PROMPT} rows={6} /> },
    {
      title: 'Hint and counter',
      render: () => (
        <TextArea label="Notes" hint="Shown to admins only." maxLength={500} showCounter />
      ),
    },
    {
      title: 'Long text scrolls inside',
      render: () => <TextArea label="Emails" defaultValue={ADDRESSES} rows={4} resize="none" />,
    },
    {
      title: 'Error',
      render: () => <TextArea label="Prompt" defaultValue="" error="Enter the prompt text." />,
    },
    {
      title: 'Disabled and read-only',
      render: () => (
        <div style={{ display: 'grid', gap: 16 }}>
          <TextArea label="Disabled" disabled defaultValue={PROMPT} rows={3} />
          <TextArea label="Read-only" readOnly defaultValue={PROMPT} rows={3} />
        </div>
      ),
    },
  ],
};
