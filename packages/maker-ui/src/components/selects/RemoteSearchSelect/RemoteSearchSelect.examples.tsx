import { useRef, useState } from 'react';
import type { JSX } from 'react';
import type { MakerExampleSet } from '../../../examples/types';
import { CompactPager } from '../../navigation/CompactPager';
import type { CompactPagerJumpProps } from '../../navigation/CompactPager';
import type { SelectOption } from '../shared/option.types';
import { RemoteSearchSelect } from './RemoteSearchSelect';
import type { RemotePage, RemotePageRequest } from './RemoteSearchSelect.types';

const field = { maxWidth: 320 } as const;
const FIRST = ['Ava', 'Ben', 'Chloe', 'Diego', 'Ella', 'Finn', 'Grace', 'Hugo', 'Iris', 'Jonah'];
const LAST = ['Adams', 'Brooks', 'Chen', 'Diaz', 'Evans', 'Fischer', 'Garcia', 'Hughes'];

const LEARNERS: readonly SelectOption[] = LAST.flatMap((last) =>
  FIRST.map((first) => ({ value: `${first}-${last}`.toLowerCase(), label: `${first} ${last}` })),
);

// Stand-in server: filters, pages and waits, honouring the abort signal.
function fakeServer(rows: readonly SelectOption[], delayMs = 400) {
  return ({ query, page, pageSize, signal }: RemotePageRequest): Promise<RemotePage> =>
    new Promise((resolve, reject) => {
      const needle = query.toLocaleLowerCase();
      const hits = rows.filter((row) => row.label.toLocaleLowerCase().includes(needle));
      const options = hits.slice((page - 1) * pageSize, page * pageSize);
      const timer = setTimeout(() => {
        resolve({ options, hasMore: page * pageSize < hits.length, total: hits.length });
      }, delayMs);
      signal.addEventListener('abort', () => {
        clearTimeout(timer);
        reject(signal.reason);
      });
    });
}

const learners = fakeServer(LEARNERS);
const cursorOnly = (request: RemotePageRequest) =>
  learners(request).then(({ options, hasMore }) => ({ options, hasMore }));

function FailsOnce(): JSX.Element {
  const failed = useRef(false);
  const loadPage = (request: RemotePageRequest): Promise<RemotePage> => {
    if (failed.current) {
      return learners(request);
    }
    failed.current = true;
    return Promise.reject(new Error('Network down'));
  };
  return <RemoteSearchSelect label="Learner" loadPage={loadPage} pageSize={10} />;
}

const VERSIONS: readonly SelectOption[] = Array.from({ length: 12 }, (_, index) => ({
  value: String(index + 1),
  label: `Version ${12 - index}`,
}));

// Plug-in proof: RemoteSearchSelect as CompactPager's jump picker.
function VersionJump({ page, onPageChange }: CompactPagerJumpProps): JSX.Element {
  return (
    <RemoteSearchSelect
      aria-label="Jump to version"
      size="xs"
      searchLabel="Search versions"
      loadPage={fakeServer(VERSIONS, 150)}
      pageSize={5}
      value={String(page)}
      valueLabel={`Version ${13 - page}`}
      onChange={(value) => onPageChange(Number(value))}
    />
  );
}

function PagerWithJump(): JSX.Element {
  const [page, setPage] = useState(3);
  return (
    <CompactPager
      page={page}
      pages={12}
      onPageChange={setPage}
      labels={{ nav: 'Version history pages' }}
      jumpSlot={(props) => <VersionJump {...props} />}
    />
  );
}

export const remoteSearchSelectExamples: MakerExampleSet = {
  group: 'Selects',
  component: 'RemoteSearchSelect',
  examples: [
    {
      title: 'Paged results, known total',
      render: () => (
        <div style={field}>
          <RemoteSearchSelect
            label="Learner"
            loadPage={learners}
            pageSize={10}
            searchLabel="Search learners"
          />
        </div>
      ),
    },
    {
      title: 'Cursor paging, end of list',
      render: () => (
        <div style={field}>
          <RemoteSearchSelect
            label="Learner"
            loadPage={cursorOnly}
            pageSize={25}
            hint="Total unknown"
          />
        </div>
      ),
    },
    {
      title: 'Value off the current page',
      render: () => (
        <div style={field}>
          <RemoteSearchSelect
            label="Learner"
            loadPage={learners}
            defaultValue="jonah-hughes"
            valueLabel="Jonah Hughes"
          />
        </div>
      ),
    },
    {
      title: 'Error, then retry',
      render: () => (
        <div style={field}>
          <FailsOnce />
        </div>
      ),
    },
    { title: 'In CompactPager as the jump picker', render: () => <PagerWithJump /> },
  ],
};
