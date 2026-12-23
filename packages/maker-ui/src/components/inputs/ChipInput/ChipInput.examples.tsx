import type { MakerExampleSet } from '../../../examples/types';
import { ChipInput } from './ChipInput';

const DOMAIN = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/;
const checkDomain = (entry: string): string | null =>
  DOMAIN.test(entry) ? null : `"${entry}" is not a domain, like school.edu.`;
const lower = (entry: string): string => entry.trim().toLowerCase();

const field = { maxWidth: 420 } as const;

export const chipInputExamples: MakerExampleSet = {
  group: 'Inputs',
  component: 'ChipInput',
  examples: [
    {
      title: 'Empty',
      render: () => (
        <div style={field}>
          <ChipInput
            label="Email domains"
            placeholder="school.edu"
            hint="Press Enter or comma to add."
          />
        </div>
      ),
    },
    {
      title: 'With chips and validation',
      render: () => (
        <div style={field}>
          <ChipInput
            label="Email domains"
            defaultValue={['riverside.example', 'staff.riverside.example']}
            validate={checkDomain}
            normalize={lower}
          />
        </div>
      ),
    },
    {
      title: 'Error',
      render: () => (
        <div style={field}>
          <ChipInput label="Email domains" error="Add at least one domain." />
        </div>
      ),
    },
    {
      title: 'Disabled',
      render: () => (
        <div style={field}>
          <ChipInput label="Email domains" defaultValue={['riverside.example']} disabled />
        </div>
      ),
    },
  ],
};
