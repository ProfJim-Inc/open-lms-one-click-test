import { useState } from 'react';
import type { JSX } from 'react';
import type { MakerExampleSet } from '../../../examples/types';
import { Pagination } from '../../navigation/Pagination';
import type { SelectOption } from '../shared/option.types';
import { Select } from './Select';

const field = { maxWidth: 320 } as const;

const ROLES: readonly SelectOption[] = [
  { value: 'learner', label: 'Learner' },
  { value: 'teacher', label: 'Teacher', description: 'Sees their classes' },
  { value: 'admin', label: 'School admin', description: 'Manages people and settings' },
  { value: 'district', label: 'District admin', disabled: true },
];

function PagerWithSelect(): JSX.Element {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  return (
    <Pagination
      page={page}
      pageSize={pageSize}
      total={46}
      onPageChange={setPage}
      onPageSizeChange={setPageSize}
    />
  );
}

export const selectExamples: MakerExampleSet = {
  group: 'Selects',
  component: 'Select',
  examples: [
    {
      title: 'Placeholder',
      render: () => (
        <div style={field}>
          <Select label="Role" options={ROLES} placeholder="Choose a role" />
        </div>
      ),
    },
    {
      title: 'Chosen, with hint',
      render: () => (
        <div style={field}>
          <Select
            label="Role"
            options={ROLES}
            defaultValue="teacher"
            hint="Decides what they see"
          />
        </div>
      ),
    },
    {
      title: 'Error',
      render: () => (
        <div style={field}>
          <Select label="Role" options={ROLES} error="Choose a role to continue" />
        </div>
      ),
    },
    {
      title: 'Sizes',
      render: () => (
        <div style={{ ...field, display: 'grid', gap: 12 }}>
          {(['xs', 'sm', 'md', 'lg'] as const).map((size) => (
            <Select
              key={size}
              aria-label={`Role, ${size}`}
              size={size}
              options={ROLES}
              defaultValue="learner"
            />
          ))}
        </div>
      ),
    },
    {
      title: 'Read-only and disabled',
      render: () => (
        <div style={{ ...field, display: 'grid', gap: 12 }}>
          <Select label="Role (read-only)" options={ROLES} defaultValue="admin" readOnly />
          <Select label="Role (disabled)" options={ROLES} defaultValue="admin" disabled />
        </div>
      ),
    },
    { title: 'In Pagination as rows per page', render: () => <PagerWithSelect /> },
  ],
};
