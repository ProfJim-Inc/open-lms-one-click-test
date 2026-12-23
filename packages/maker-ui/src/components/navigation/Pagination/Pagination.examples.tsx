import { useState } from 'react';
import type { JSX } from 'react';
import type { MakerExampleSet } from '../../../examples/types';
import { Pagination } from './Pagination';
import type { PaginationProps } from './Pagination.types';

type DemoProps = Partial<Omit<PaginationProps, 'onPageChange' | 'onPageSizeChange'>>;

function Demo({ total = 46, page: start = 1, ...rest }: DemoProps): JSX.Element {
  const [page, setPage] = useState(start);
  const [pageSize, setPageSize] = useState(rest.pageSize ?? 10);
  return (
    <Pagination
      {...rest}
      page={page}
      pageSize={pageSize}
      total={total}
      onPageChange={setPage}
      onPageSizeChange={setPageSize}
    />
  );
}

export const paginationExamples: MakerExampleSet = {
  group: 'Navigation',
  component: 'Pagination',
  examples: [
    { title: 'First page', render: () => <Demo /> },
    { title: 'Last, partial page', render: () => <Demo page={5} /> },
    { title: 'Large total', render: () => <Demo total={12_480} page={3} pageSize={25} /> },
    { title: 'No rows', render: () => <Demo total={0} /> },
    { title: 'Total unknown', render: () => <Demo total={null} page={2} /> },
    {
      title: 'Without rows per page',
      render: () => <Pagination page={2} pageSize={10} total={46} onPageChange={() => undefined} />,
    },
  ],
};
