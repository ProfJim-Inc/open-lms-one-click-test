import { useState } from 'react';
import type { JSX } from 'react';
import type { MakerExampleSet } from '../../../examples/types';
import { Button } from '../../actions/Button';
import { EmptyState } from '../EmptyState';
import { Table } from './Table';
import { INVOICE_COLUMNS, LEARNER_COLUMNS } from './Table.examples.columns';
import { EXAMPLE_INVOICES, EXAMPLE_LEARNERS } from './Table.examples.data';
import { LearnersDemo } from './Table.examples.demo';
import { SearchIcon } from '../../../icons';

const byId = (r: { id: string }): string => r.id;

function ErrorDemo(): JSX.Element {
  const [failed, setFailed] = useState(true);
  return (
    <Table
      caption="Learners"
      columns={LEARNER_COLUMNS}
      rows={failed ? [] : EXAMPLE_LEARNERS.slice(0, 3)}
      getRowId={byId}
      error={
        failed ? { message: "Couldn't load learners.", onRetry: () => setFailed(false) } : null
      }
    />
  );
}

const noMatches = (
  <EmptyState
    role="status"
    icon={<SearchIcon />}
    title="No learners match"
    body="Try a different search or clear the filters."
    action={
      <Button variant="secondary" size="sm">
        Clear search and filters
      </Button>
    }
  />
);

export const tableExamples: MakerExampleSet = {
  group: 'Data',
  component: 'Table',
  examples: [
    { title: 'Sort, select, row actions and pager', render: () => <LearnersDemo /> },
    {
      title: 'Billing: end-aligned numbers',
      render: () => (
        <Table
          caption="Invoices"
          columns={INVOICE_COLUMNS}
          rows={EXAMPLE_INVOICES}
          getRowId={byId}
          minWidth={480}
        />
      ),
    },
    {
      title: 'Sticky header in a fixed-height box',
      render: () => <LearnersDemo maxHeight={320} footer={undefined} rows={EXAMPLE_LEARNERS} />,
    },
    { title: 'Loading', render: () => <LearnersDemo loading /> },
    { title: 'Empty', render: () => <LearnersDemo rows={[]} empty={noMatches} /> },
    { title: 'Error then retry', render: () => <ErrorDemo /> },
  ],
};
