import type { MakerExampleSet } from '../../../examples/types';
import { TextField } from './TextField';
import { SearchIcon } from '../../../icons';

const stack = { display: 'grid', gap: 16, maxWidth: 360 } as const;

export const textFieldExamples: MakerExampleSet = {
  group: 'Inputs',
  component: 'TextField',
  examples: [
    {
      title: 'Label',
      render: () => <TextField label="School name" placeholder="Riverside High" />,
    },
    {
      title: 'Hint',
      render: () => <TextField label="Work email" hint="We send the sign-in code here." />,
    },
    {
      title: 'Error',
      render: () => (
        <TextField label="Work email" defaultValue="ana@" error="Enter a full email address." />
      ),
    },
    {
      title: 'Counter',
      render: () => (
        <TextField label="Display name" maxLength={40} showCounter defaultValue="Ms Rivera" />
      ),
    },
    {
      title: 'Prefix and suffix',
      render: () => (
        <div style={stack}>
          <TextField label="Website" prefix="https://" suffix=".edu" />
          <TextField label="Search staff" prefix={<SearchIcon />} />
        </div>
      ),
    },
    {
      title: 'Sizes',
      render: () => (
        <div style={stack}>
          <TextField label="Small" size="sm" />
          <TextField label="Medium" size="md" />
          <TextField label="Large" size="lg" />
        </div>
      ),
    },
    {
      title: 'Disabled and read-only',
      render: () => (
        <div style={stack}>
          <TextField label="District" disabled defaultValue="North County" />
          <TextField label="Org id" readOnly defaultValue="org_4821" />
        </div>
      ),
    },
  ],
};
