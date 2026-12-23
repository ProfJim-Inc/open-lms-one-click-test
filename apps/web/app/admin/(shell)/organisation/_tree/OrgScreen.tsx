'use client';

import type { OrgUnitList } from '@open-lms/contracts';
import { PageHeader } from '@open-lms/maker-ui';
import { useEffect, useRef, type JSX, type ReactNode } from 'react';
import { PageStack } from '../../../_ui/parts';
import { INTRO } from '../_copy/org-tree';
import type { Answer } from '../_data/answer';
import { AddUnit } from '../_unit/AddUnit';
import { UnitLoading } from '../_unit/UnitLoading';
import { Columns, Page, Part, UnitPart } from './styles';
import { TreePanel } from './TreePanel';
import { TreeProvider, useOrgTree } from './TreeProvider';

function Panels({ children }: { children: ReactNode }): JSX.Element {
  const { selected, opening } = useOrgTree();
  const unit = useRef<HTMLDivElement>(null);
  // The card scrolls by itself beside a long tree: another unit starts at the top of its card.
  useEffect(() => {
    if (unit.current) {
      unit.current.scrollTop = 0;
    }
  }, [selected]);
  return (
    <Columns data-showing={selected === null ? 'tree' : 'unit'}>
      <Part data-part="tree">
        <TreePanel />
      </Part>
      <UnitPart ref={unit} data-part="unit">
        {opening ? <UnitLoading /> : children}
      </UnitPart>
    </Columns>
  );
}

interface OrgScreenProps {
  title: string;
  first: Answer<OrgUnitList>;
  canManage: boolean;
  /** The chosen unit's card: the page, which the address decides. */
  children: ReactNode;
}

/** The Teams section: the tree, which stays, and beside it the card of the chosen unit. */
export function OrgScreen({ title, first, canManage, children }: OrgScreenProps): JSX.Element {
  return (
    <TreeProvider first={first} canManage={canManage}>
      <Page>
        <PageStack>
          <PageHeader
            title={title}
            description={INTRO}
            actions={canManage ? <AddUnit parent={null} /> : undefined}
          />
          <Panels>{children}</Panels>
        </PageStack>
      </Page>
    </TreeProvider>
  );
}
