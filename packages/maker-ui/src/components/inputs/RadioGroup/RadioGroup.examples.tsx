import type { MakerExampleSet } from '../../../examples/types';
import { RadioGroup } from './RadioGroup';
import type { RadioOption } from './RadioGroup.types';

const DIGEST: readonly RadioOption[] = [
  { value: 'day', label: 'Daily' },
  { value: 'week', label: 'Weekly', description: 'Sent on Mondays' },
  { value: 'never', label: 'Never' },
];

const WITH_DISABLED: readonly RadioOption[] = [
  ...DIGEST,
  { value: 'hour', label: 'Hourly', disabled: true },
];

export const radioGroupExamples: MakerExampleSet = {
  group: 'Inputs',
  component: 'RadioGroup',
  examples: [
    {
      title: 'Vertical',
      render: () => <RadioGroup label="Digest" options={DIGEST} defaultValue="week" />,
    },
    {
      title: 'Horizontal',
      render: () => (
        <RadioGroup label="Digest" options={DIGEST} orientation="horizontal" defaultValue="day" />
      ),
    },
    {
      title: 'Disabled option',
      render: () => <RadioGroup label="Digest" options={WITH_DISABLED} />,
    },
    {
      title: 'Disabled group',
      render: () => <RadioGroup label="Digest" options={DIGEST} defaultValue="week" disabled />,
    },
    {
      title: 'Error',
      render: () => (
        <RadioGroup label="Digest" options={DIGEST} error="Choose how often to send it." />
      ),
    },
  ],
};
