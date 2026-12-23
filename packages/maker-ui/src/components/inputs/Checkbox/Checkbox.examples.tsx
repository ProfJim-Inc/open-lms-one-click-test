import type { MakerExampleSet } from '../../../examples/types';
import { makerTokens } from '../../../theme/tokens';
import { Checkbox } from './Checkbox';

const stack = { display: 'grid', gap: 12 } as const;
const list = { listStyle: 'none', margin: 0, padding: 0, display: 'grid' } as const;
const item = {
  display: 'flex',
  minHeight: 56,
  borderBottom: `1px solid ${makerTokens.border.default}`,
} as const;

export const checkboxExamples: MakerExampleSet = {
  group: 'Inputs',
  component: 'Checkbox',
  examples: [
    { title: 'Unchecked', render: () => <Checkbox label="Send me a copy" /> },
    { title: 'Checked', render: () => <Checkbox label="Send me a copy" defaultChecked /> },
    { title: 'Indeterminate', render: () => <Checkbox label="All schools" indeterminate /> },
    {
      title: 'With description',
      render: () => <Checkbox label="Archive class" description="Hidden from lists and reports." />,
    },
    {
      title: 'Disabled',
      render: () => (
        <div style={stack}>
          <Checkbox label="Locked off" disabled />
          <Checkbox label="Locked on" disabled defaultChecked />
        </div>
      ),
    },
    {
      title: 'Rows of a list',
      render: () => (
        <ul style={list} aria-label="Courses">
          <li style={item}>
            <Checkbox row label="Price talk" />
          </li>
          <li style={item}>
            <Checkbox row label="Safe lifting" description="Draft" defaultChecked />
          </li>
          <li style={item}>
            <Checkbox row label="First aid" description="In this path already" disabled checked />
          </li>
        </ul>
      ),
    },
  ],
};
