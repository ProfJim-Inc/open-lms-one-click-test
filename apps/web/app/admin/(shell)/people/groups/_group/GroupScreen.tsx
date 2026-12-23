'use client';

import type { Group } from '@open-lms/contracts';
import {
  Breadcrumbs,
  EmptyState,
  Notice,
  PageHeader,
  SearchIcon,
  SectionCard,
} from '@open-lms/maker-ui';
import { useState, type JSX } from 'react';
import { useCleanAddress } from '../../../../_list/paging';
import { ProblemCard } from '../../../../_list/ProblemCard';
import { ActionLink, Card, PageStack, ShellLink } from '../../../../_ui/parts';
import { Stack, Title } from '../../_person/styles';
import { CREATED, READ_ONLY_NOTE, SYNCED_NOTE } from '../_copy/groups';
import { GROUPS_PATH, membersHref } from '../_list/list-state';
import { AddPeople } from './AddPeople';
import { PageMessage } from './ChangeMessage';
import { DeleteSection } from './DeleteSection';
import { DetailsSection } from './DetailsSection';
import type { GroupView, MembersView } from './load';
import { MembersList } from './MembersList';
import { groupAbilities, type GroupAbilities } from './rules';
import { AddBlock } from './styles';
import { useGroupChanges, type GroupChanges } from './useGroupChanges';

const NOTES = { read_only: READ_ONLY_NOTE, synced: SYNCED_NOTE } as const;

function Trail({ current }: { current: string }): JSX.Element {
  return (
    <Breadcrumbs
      linkComponent={ShellLink}
      items={[{ label: 'Groups', href: GROUPS_PATH }, { label: current }]}
    />
  );
}

/** No group at this address, or it was deleted while the page was open. */
function Missing({ title }: { title: string }): JSX.Element {
  return (
    <PageStack>
      <PageHeader title={title} breadcrumbs={<Trail current="Group" />} />
      <Card>
        <EmptyState
          icon={<SearchIcon />}
          title="No group is at this address"
          body="It may have been deleted, or the link may be mistyped."
          action={<ActionLink href={GROUPS_PATH}>Back to groups</ActionLink>}
        />
      </Card>
    </PageStack>
  );
}

interface MembersSectionProps {
  group: Group;
  members: MembersView;
  abilities: GroupAbilities;
  changes: GroupChanges;
  refusedSearch: boolean;
}

function MembersSection({ members, ...rest }: MembersSectionProps): JSX.Element {
  const { group, abilities, changes } = rest;
  return (
    <SectionCard title="Members">
      <Stack>
        {abilities.add ? (
          <AddBlock>
            <AddPeople groupId={group.id} changes={changes} />
          </AddBlock>
        ) : null}
        <MembersList view={members} {...rest} />
      </Stack>
    </SectionCard>
  );
}

interface OneGroupProps {
  group: Group;
  members: MembersView;
  canManage: boolean;
  refusedSearch: boolean;
  created: boolean;
  onLeaving: (leaving: boolean) => void;
}

function OneGroup(props: OneGroupProps): JSX.Element {
  const { group, members, canManage, refusedSearch, created, onLeaving } = props;
  const changes = useGroupChanges();
  const abilities = groupAbilities(group.source, canManage);
  const recovered = members.kind === 'rows' && members.recovered;
  useCleanAddress(created || recovered || refusedSearch, membersHref(group.id, members.state));
  return (
    <PageStack>
      <PageHeader
        title={<Title>{group.name}</Title>}
        breadcrumbs={<Trail current={group.name} />}
      />
      {created ? <Notice tone="info">{CREATED}</Notice> : null}
      {abilities.limit ? <Notice tone="neutral">{NOTES[abilities.limit]}</Notice> : null}
      <PageMessage changes={changes} shown={group} />
      <DetailsSection group={group} canEdit={abilities.edit} changes={changes} />
      <MembersSection
        group={group}
        members={members}
        abilities={abilities}
        changes={changes}
        refusedSearch={refusedSearch}
      />
      {abilities.delete ? (
        <DeleteSection group={group} changes={changes} onLeaving={onLeaving} />
      ) : null}
    </PageStack>
  );
}

export interface GroupScreenProps {
  view: GroupView;
  /** From `/me`: only decides what is offered; the API decides what is done. */
  canManage: boolean;
  /** The address asked for a member search the API would refuse. */
  refusedSearch?: boolean;
  /** The address says this group was just made. */
  created?: boolean;
}

/** One group's page: the group and its people, or why there is none to show. */
export function GroupScreen(props: GroupScreenProps): JSX.Element {
  const { view, canManage, refusedSearch = false, created = false } = props;
  // A group this page has shown and now cannot find was deleted while it was open.
  const [shown, setShown] = useState(view.kind === 'group');
  const [leaving, setLeaving] = useState(false);
  if (view.kind === 'group' && !shown) {
    setShown(true);
  }
  if (view.kind === 'missing') {
    const gone = leaving ? 'This group was deleted' : 'This group no longer exists';
    return <Missing title={shown ? gone : 'This group does not exist'} />;
  }
  if (view.kind === 'problem') {
    return (
      <PageStack>
        <PageHeader title="Group" breadcrumbs={<Trail current="Group" />} />
        <ProblemCard problem={view.problem} rows="groups" clearHref={GROUPS_PATH} />
      </PageStack>
    );
  }
  return (
    <OneGroup
      group={view.group}
      members={view.members}
      canManage={canManage}
      refusedSearch={refusedSearch}
      created={created}
      onLeaving={setLeaving}
    />
  );
}
