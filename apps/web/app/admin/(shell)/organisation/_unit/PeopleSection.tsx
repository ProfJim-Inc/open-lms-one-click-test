'use client';

import type { OrgUnit, OrgUnitMember, OrgUnitMemberList } from '@open-lms/contracts';
import { SearchField, SectionCard, Spinner, Switch } from '@open-lms/maker-ui';
import { useState, type JSX } from 'react';
import { VisuallyHidden } from '../../../_ui/parts';
import { peopleCount } from '../_copy/org-tree';
import { givenBy, memberPlaces, PEOPLE_COPY } from '../_copy/people';
import type { Answer } from '../_data/answer';
import type { DataQuery } from '../_data/client';
import { usePages, type Pages } from '../_data/usePages';
import { ListEnd } from '../_parts/ListEnd';
import { MemberNote } from '../_parts/MemberNote';
import { Quiet, Stack } from '../_tree/styles';
import { useOrgTree } from '../_tree/TreeProvider';
import { AddMember } from './AddMember';
import { PersonRow } from './PersonRow';
import { RemoveButton, RemoveDialog, useRemoveMember, type Removal } from './RemoveMember';
import { People } from './styles';
import { useMemberChange } from './useMemberChange';

interface Asked {
  search: string;
  below: boolean;
}

function emptyCopy({ search, below }: Asked): string {
  if (search !== '') {
    return PEOPLE_COPY.notFound;
  }
  return below ? PEOPLE_COPY.emptyBelow : PEOPLE_COPY.empty;
}

function status({ status: now, items, hasMore }: Pages<OrgUnitMember>): string {
  if (now === 'loading') {
    return PEOPLE_COPY.loading;
  }
  return `${peopleCount(items.length)} shown${hasMore ? ', and there are more' : ''}`;
}

const queryOf = (id: string, { search, below }: Asked): DataQuery => ({
  view: 'members',
  id,
  ...(below ? { below: 'true' } : {}),
  ...(search === '' ? {} : { q: search }),
});

interface MemberListProps {
  unit: OrgUnit;
  asked: Asked;
  members: Pages<OrgUnitMember>;
  linked: boolean;
  list: Removal['list'];
  /** Null for a person who may not remove anyone. */
  removal: Removal | null;
}

function MemberList(props: MemberListProps): JSX.Element {
  const { unit, asked, members, linked, list, removal } = props;
  const { state } = useOrgTree();
  const { items } = members;
  const loading = members.status === 'loading';
  return (
    <>
      <People ref={list} tabIndex={-1} aria-label={PEOPLE_COPY.list} aria-busy={loading}>
        {items.map((member) => (
          <PersonRow
            key={member.id}
            person={member}
            linked={linked}
            notes={[
              asked.below ? memberPlaces(member, unit, state.units) : null,
              givenBy(member.memberships.map((held) => held.source)),
            ]}
            action={
              removal ? <RemoveButton unit={unit} member={member} removal={removal} /> : undefined
            }
          />
        ))}
      </People>
      {loading && items.length === 0 ? <Spinner /> : null}
      {members.status === 'loaded' && items.length === 0 ? <Quiet>{emptyCopy(asked)}</Quiet> : null}
      <ListEnd pages={members} moreLabel={PEOPLE_COPY.more} list={list} />
    </>
  );
}

interface PeopleSectionProps {
  unit: OrgUnit;
  first: Answer<OrgUnitMemberList>;
  linked: boolean;
  /** Whether the viewer may place people here and remove them. The API decides in the end. */
  canManage: boolean;
}

/** The people placed in a unit and, when asked, in the units below it. */
export function PeopleSection(props: PeopleSectionProps): JSX.Element {
  const { unit, first, linked, canManage } = props;
  const [text, setText] = useState('');
  const [below, setBelow] = useState(false);
  const search = text.trim();
  const members = usePages<OrgUnitMember>(queryOf(unit.id, { search, below }), first);
  const changes = useMemberChange(unit.id, members.again);
  const removal = useRemoveMember(changes, members.items);
  return (
    <SectionCard title={PEOPLE_COPY.title} headingLevel={3}>
      <Stack>
        {canManage ? <AddMember unit={unit} changes={changes} /> : null}
        <MemberNote changes={changes} />
        <SearchField
          size="md"
          aria-label={PEOPLE_COPY.search}
          placeholder={PEOPLE_COPY.search}
          value={text}
          maxLength={100}
          debounceMs={300}
          onChange={setText}
        />
        {unit.childCount > 0 ? (
          <Switch label={PEOPLE_COPY.below} checked={below} onChange={setBelow} />
        ) : null}
        <VisuallyHidden role="status">{status(members)}</VisuallyHidden>
        <MemberList
          unit={unit}
          asked={{ search, below }}
          members={members}
          linked={linked}
          list={removal.list}
          removal={canManage ? removal : null}
        />
        <RemoveDialog unit={unit} removal={removal} busy={changes.busy} />
      </Stack>
    </SectionCard>
  );
}
