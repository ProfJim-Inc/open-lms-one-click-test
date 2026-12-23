import { useMemo, useState } from 'react';
import type { JSX } from 'react';
import { useExamplePreview } from '../../../examples/preview';
import { Pagination } from '../../navigation/Pagination';
import { sortRows } from './sortModel';
import { Table } from './Table';
import { exampleRowActions, LEARNER_COLUMNS, learnerSortValue } from './Table.examples.columns';
import { EXAMPLE_LEARNERS } from './Table.examples.data';
import type { ExampleLearner } from './Table.examples.data';
import type { SortState, TableProps } from './Table.types';

// Local stand-in for a server list: sort, then slice one page.
function useLocalPage(rows: readonly ExampleLearner[]) {
  const [sort, setSort] = useState<SortState | null>({ key: 'name', direction: 'ascending' });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const sorted = useMemo(() => sortRows(rows, sort, learnerSortValue), [rows, sort]);
  const visible = useMemo(
    () => sorted.slice((page - 1) * pageSize, page * pageSize),
    [sorted, page, pageSize],
  );
  const onSortChange = (next: SortState) => {
    setSort(next);
    setPage(1);
  };
  return { sort, onSortChange, page, setPage, pageSize, setPageSize, visible };
}

export type LearnersDemoProps = Partial<TableProps<ExampleLearner>>;

/** Learners table: sort, select, row click, row actions and the Pagination footer. */
export function LearnersDemo(props: LearnersDemoProps): JSX.Element {
  const { loading } = useExamplePreview();
  const local = useLocalPage(props.rows ?? EXAMPLE_LEARNERS);
  const [selected, setSelected] = useState<string[]>([]);
  const [last, setLast] = useState('');
  const footer = (
    <Pagination
      page={local.page}
      pageSize={local.pageSize}
      total={(props.rows ?? EXAMPLE_LEARNERS).length}
      onPageChange={local.setPage}
      onPageSizeChange={local.setPageSize}
    />
  );
  return (
    <div style={{ display: 'grid', gap: 8 }}>
      <Table
        caption="Learners"
        columns={LEARNER_COLUMNS}
        rows={local.visible}
        getRowId={(r) => r.id}
        getRowLabel={(r) => r.name}
        sort={local.sort}
        onSortChange={local.onSortChange}
        selection={{ selected, onChange: setSelected }}
        onRowClick={(r) => setLast(`Opened ${r.name}`)}
        rowActions={exampleRowActions((action, r) => setLast(`${action} ${r.name}`))}
        loading={loading}
        footer={footer}
        {...props}
      />
      <p role="status" style={{ margin: 0, fontSize: 13 }}>
        {selected.length} selected{last ? ` · ${last}` : ''}
      </p>
    </div>
  );
}
