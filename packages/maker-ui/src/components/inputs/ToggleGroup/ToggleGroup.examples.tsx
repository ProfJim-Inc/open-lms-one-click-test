import { useState, type JSX } from 'react';
import type { MakerExampleSet } from '../../../examples/types';
import { ToggleGroup } from './ToggleGroup';

const ROLES = [
  { value: 'all', label: 'All' },
  { value: 'admins', label: 'Admins' },
  { value: 'authors', label: 'Authors' },
  { value: 'managers', label: 'Managers' },
];

function RoleFilter(): JSX.Element {
  const [role, setRole] = useState('all');
  return <ToggleGroup aria-label="Role" options={ROLES} value={role} onChange={setRole} />;
}

export const toggleGroupExamples: MakerExampleSet = {
  group: 'Inputs',
  component: 'ToggleGroup',
  examples: [
    { title: 'List filter', render: () => <RoleFilter /> },
    {
      title: 'Narrow: options wrap',
      render: () => (
        <div style={{ width: 220 }}>
          <RoleFilter />
        </div>
      ),
    },
  ],
};
