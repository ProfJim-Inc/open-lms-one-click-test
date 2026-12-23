import { useState } from 'react';
import type { JSX } from 'react';
import type { MakerExampleSet } from '../../../examples/types';
import { Button } from '../../actions/Button';
import { CompactPager } from './CompactPager';
import type { CompactPagerJumpProps } from './CompactPager.types';

function Demo({ start = 3, pages = 12 }: { start?: number; pages?: number }): JSX.Element {
  const [page, setPage] = useState(start);
  return <CompactPager page={page} pages={pages} onPageChange={setPage} />;
}

// Stand-in for PR 07's searchable jump picker.
function JumpToNewest({ page, onPageChange }: CompactPagerJumpProps): JSX.Element {
  return (
    <Button variant="tertiary" size="sm" disabled={page === 1} onClick={() => onPageChange(1)}>
      Newest
    </Button>
  );
}

function WithJump(): JSX.Element {
  const [page, setPage] = useState(7);
  return (
    <CompactPager
      page={page}
      pages={12}
      onPageChange={setPage}
      labels={{ nav: 'Version history pages' }}
      jumpSlot={(props) => <JumpToNewest {...props} />}
    />
  );
}

function TextEnds(): JSX.Element {
  const [page, setPage] = useState(1);
  return (
    <div style={{ maxWidth: 520 }}>
      <CompactPager
        page={page}
        pages={2}
        onPageChange={setPage}
        ends="text"
        labels={{ nav: 'Version history pages', first: 'Newest', last: 'Oldest' }}
      />
    </div>
  );
}

export const compactPagerExamples: MakerExampleSet = {
  group: 'Navigation',
  component: 'CompactPager',
  examples: [
    { title: 'Middle page', render: () => <Demo /> },
    { title: 'First page', render: () => <Demo start={1} /> },
    { title: 'Last page', render: () => <Demo start={12} /> },
    { title: 'Single page', render: () => <Demo start={1} pages={1} /> },
    { title: 'With jump slot', render: () => <WithJump /> },
    { title: 'Text ends (version history footer)', render: () => <TextEnds /> },
  ],
};
