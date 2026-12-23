'use client';

import type { OrgUnit } from '@open-lms/contracts';
import { EmptyState, SearchField, SectionCard } from '@open-lms/maker-ui';
import { useRef, useState, type JSX } from 'react';
import { AdminIcon } from '../../../_ui/AdminIcon';
import { NO_UNITS, SEARCH_HINT, SEARCH_LABEL, TREE_HINT, TREE_TITLE } from '../_copy/org-tree';
import { Stack } from './styles';
import { groupOf, itemsOf, TOP } from './tree-state';
import { useOrgTree } from './TreeProvider';
import { UnitResults } from './UnitResults';
import { UnitTree } from './UnitTree';

const SEARCH_WAIT_MS = 300;
const SEARCH_MAX = 100;

function NoUnits(): JSX.Element {
  const { canManage } = useOrgTree();
  return (
    <EmptyState
      icon={<AdminIcon name="orgTree" />}
      title={NO_UNITS.title}
      body={canManage ? NO_UNITS.manage : NO_UNITS.read}
    />
  );
}

/** The search box over the tree; while there is something in it, what it finds takes the tree's place. */
function Units(): JSX.Element {
  const tree = useOrgTree();
  const box = useRef<HTMLInputElement>(null);
  const [text, setText] = useState('');
  const search = text.trim();
  const choose = async (unit: OrgUnit): Promise<void> => {
    await tree.reveal(unit);
    setText('');
    tree.select(unit.id);
    tree.focusTree();
  };
  const clear = (): void => {
    setText('');
    box.current?.focus();
  };
  return (
    <Stack>
      <SearchField
        ref={box}
        size="md"
        aria-label={SEARCH_LABEL}
        placeholder={SEARCH_HINT}
        value={text}
        maxLength={SEARCH_MAX}
        debounceMs={SEARCH_WAIT_MS}
        onChange={setText}
      />
      {search === '' ? (
        <UnitTree />
      ) : (
        <UnitResults search={search} onChoose={(unit) => void choose(unit)} onClear={clear} />
      )}
    </Stack>
  );
}

/** The card with the tree. There is nothing to search or count until the first unit is there. */
export function TreePanel(): JSX.Element {
  const { state } = useOrgTree();
  const empty = groupOf(state, TOP).status === 'loaded' && itemsOf(state, TOP).length === 0;
  return (
    <SectionCard title={TREE_TITLE} description={empty ? undefined : TREE_HINT}>
      {empty ? <NoUnits /> : <Units />}
    </SectionCard>
  );
}
