import type { MakerExampleSet } from '../../../examples/types';
import { ShellAccount } from './ShellAccount';

export const shellAccountExamples: MakerExampleSet = {
  group: 'Shell',
  component: 'ShellAccount',
  examples: [
    { title: 'Name and role', render: () => <ShellAccount name="Sam Adeyemi" role="Admin" /> },
    { title: 'Name only', render: () => <ShellAccount name="Priya Raman" /> },
    {
      title: 'Compact (avatar only)',
      render: () => <ShellAccount name="Sam Adeyemi" role="Admin" compact />,
    },
  ],
};
