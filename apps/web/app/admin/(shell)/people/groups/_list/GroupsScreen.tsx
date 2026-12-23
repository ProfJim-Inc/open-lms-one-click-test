'use client';

import { PageHeader } from '@open-lms/maker-ui';
import type { JSX } from 'react';
import { PageStack } from '../../../../_ui/parts';
import { SectionNav } from '../../_sections/SectionNav';
import { GROUPS_HEADING, GROUPS_INTRO } from '../_copy/groups';
import { NewGroupButton } from '../_form/NewGroupDialog';
import { GroupsList } from './GroupsList';
import type { GroupsView } from './load';

export interface GroupsScreenProps {
  view: GroupsView;
  /** From `/me`: only hides the ways to change groups; the API decides. */
  canManage: boolean;
  /** The address asked for a search the API would refuse. */
  refusedSearch?: boolean;
  /** The group the person came from was just deleted. */
  deleted?: boolean;
}

/** The Groups half of the People section: its heading, then the list. */
export function GroupsScreen(props: GroupsScreenProps): JSX.Element {
  const { view, canManage, refusedSearch = false, deleted = false } = props;
  return (
    <PageStack>
      <PageHeader
        breadcrumbs={<SectionNav current="groups" />}
        title={GROUPS_HEADING}
        description={GROUPS_INTRO}
        actions={canManage ? <NewGroupButton /> : undefined}
      />
      <GroupsList view={view} refusedSearch={refusedSearch} deleted={deleted} />
    </PageStack>
  );
}
