import type { MakerExampleSet } from '../../../examples/types';
import { Lozenge } from './Lozenge';
import type { LozengeTone } from './Lozenge.types';
import { CheckIcon, ErrorIcon } from '../../../icons';

const row = { display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' } as const;

const TONES: readonly { tone: LozengeTone; label: string }[] = [
  { tone: 'neutral', label: 'Draft' },
  { tone: 'info', label: 'Invited' },
  { tone: 'success', label: 'Active' },
  { tone: 'warning', label: 'Paused' },
  { tone: 'error', label: 'Flagged' },
];

export const lozengeExamples: MakerExampleSet = {
  group: 'Data',
  component: 'Lozenge',
  examples: [
    {
      title: 'Tones',
      render: () => (
        <div style={row}>
          {TONES.map(({ tone, label }) => (
            <Lozenge key={tone} tone={tone}>
              {label}
            </Lozenge>
          ))}
        </div>
      ),
    },
    {
      title: 'With a dot',
      render: () => (
        <div style={row}>
          {TONES.map(({ tone, label }) => (
            <Lozenge key={tone} tone={tone} dot>
              {label}
            </Lozenge>
          ))}
        </div>
      ),
    },
    {
      title: 'With an icon',
      render: () => (
        <div style={row}>
          <Lozenge tone="success" icon={<CheckIcon />}>
            Paid
          </Lozenge>
          <Lozenge tone="error" icon={<ErrorIcon />}>
            Overdue
          </Lozenge>
        </div>
      ),
    },
  ],
};
